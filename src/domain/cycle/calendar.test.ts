import { calendarMarks, PHASE_INFO, phaseOn, type Phase } from '@/domain/cycle';

import { history, run, SIX_REGULAR_STARTS } from './test-helpers';

const sixRegular = history(SIX_REGULAR_STARTS);
const TODAY = '2026-07-01'; // cycle day 10 of the cycle that started 06-22

describe('phaseOn', () => {
  it('returns null with no data or before the first logged period', () => {
    expect(phaseOn([], '2026-07-01', TODAY)).toBeNull();
    expect(phaseOn(sixRegular, '2026-01-04', TODAY)).toBeNull();
  });

  it('matches the snapshot phase for today', () => {
    expect(phaseOn(sixRegular, TODAY, TODAY)).toBe('follicular');
  });

  it('gives past dates their real historical phase', () => {
    // Cycle 03-02 → 03-30: period 03-02..03-06, ovulation 03-16.
    expect(phaseOn(sixRegular, '2026-03-04', TODAY)).toBe('menstrual');
    expect(phaseOn(sixRegular, '2026-03-10', TODAY)).toBe('follicular');
    expect(phaseOn(sixRegular, '2026-03-15', TODAY)).toBe('ovulatory');
    expect(phaseOn(sixRegular, '2026-03-18', TODAY)).toBe('luteal');
  });

  it('uses the actual next period, not the predicted length, for history', () => {
    // Cycles 22, 38, 24, 40 (predicted length 32). Cycle 01-23 → 03-02 is 38 days: ovulation 02-16.
    const days = history(['2026-01-01', '2026-01-23', '2026-03-02', '2026-03-26', '2026-05-05']);
    const today = '2026-05-10';
    expect(phaseOn(days, '2026-02-14', today)).toBe('follicular'); // ovulation − 2
    expect(phaseOn(days, '2026-02-15', today)).toBe('ovulatory');
    expect(phaseOn(days, '2026-02-17', today)).toBe('ovulatory');
    expect(phaseOn(days, '2026-02-18', today)).toBe('luteal');
    expect(phaseOn(days, '2026-03-01', today)).toBe('luteal');
  });

  it('projects future dates for the current cycle and 3 more, then returns null', () => {
    // Projected starts: 07-20, 08-17, 09-14; a 4th would start 10-12.
    expect(phaseOn(sixRegular, '2026-07-06', TODAY)).toBe('ovulatory');
    expect(phaseOn(sixRegular, '2026-07-20', TODAY)).toBe('menstrual');
    expect(phaseOn(sixRegular, '2026-09-14', TODAY)).toBe('menstrual');
    expect(phaseOn(sixRegular, '2026-09-18', TODAY)).toBe('menstrual');
    expect(phaseOn(sixRegular, '2026-09-19', TODAY)).toBe('follicular');
    expect(phaseOn(sixRegular, '2026-09-28', TODAY)).toBe('ovulatory'); // 10-12 − 14
    expect(phaseOn(sixRegular, '2026-10-11', TODAY)).toBe('luteal');
    expect(phaseOn(sixRegular, '2026-10-12', TODAY)).toBeNull();
    expect(phaseOn(sixRegular, '2027-03-01', TODAY)).toBeNull();
  });

  it('returns null for future dates while the period is late', () => {
    expect(phaseOn(sixRegular, '2026-07-23', '2026-07-23')).toBe('luteal');
    expect(phaseOn(sixRegular, '2026-07-24', '2026-07-23')).toBeNull();
  });

  it('collapses phases in a 21-day cycle: no follicular days', () => {
    const days = history(['2026-01-01', '2026-01-22', '2026-02-12', '2026-03-05'], 7);
    const today = '2026-03-12';
    const phases = new Set<Phase | null>();
    // Current cycle and the next projected one (03-26 → 04-16).
    for (let day = 5; day <= 31; day++) {
      phases.add(phaseOn(days, `2026-03-${String(day).padStart(2, '0')}`, today));
    }
    for (let day = 1; day <= 15; day++) {
      phases.add(phaseOn(days, `2026-04-${String(day).padStart(2, '0')}`, today));
    }
    expect([...phases].sort()).toEqual(['luteal', 'menstrual', 'ovulatory']);
    expect(phaseOn(days, '2026-04-01', today)).toBe('menstrual'); // ovulation 04-02 − 1
    expect(phaseOn(days, '2026-04-02', today)).toBe('ovulatory');
  });
});

describe('calendarMarks', () => {
  it('returns an entry for every date in range, inclusive', () => {
    const marks = calendarMarks(sixRegular, '2026-06-28', '2026-07-03', TODAY);
    expect(Object.keys(marks)).toEqual([
      '2026-06-28',
      '2026-06-29',
      '2026-06-30',
      '2026-07-01',
      '2026-07-02',
      '2026-07-03',
    ]);
  });

  it('returns nothing when from is after to', () => {
    expect(calendarMarks(sixRegular, '2026-07-03', '2026-07-01', TODAY)).toEqual({});
  });

  it('shows only logged flow with no periods', () => {
    const days = [{ date: '2026-06-30', flow: 'spotting' as const }];
    expect(calendarMarks(days, '2026-06-29', '2026-07-02', TODAY)).toEqual({
      '2026-06-29': {},
      '2026-06-30': { logged: 'spotting' },
      '2026-07-01': {},
      '2026-07-02': {},
    });
  });

  it('marks logged days with their phase and never projects onto past days or today', () => {
    const marks = calendarMarks(sixRegular, '2026-06-21', '2026-07-01', TODAY);
    expect(marks['2026-06-21']).toEqual({ phase: 'luteal' });
    expect(marks['2026-06-22']).toEqual({ logged: 'medium', phase: 'menstrual' });
    expect(marks['2026-06-26']).toEqual({ logged: 'medium', phase: 'menstrual' });
    expect(marks['2026-06-27']).toEqual({ phase: 'follicular' });
    // Today is inside the fertile window but gets no projected marks.
    expect(marks[TODAY]).toEqual({ phase: 'follicular' });
  });

  it('projects fertile days, ovulation and the next period after today', () => {
    const marks = calendarMarks(sixRegular, '2026-07-02', '2026-07-25', TODAY);
    expect(marks['2026-07-02']).toEqual({ fertile: true, phase: 'follicular' });
    expect(marks['2026-07-06']).toEqual({ fertile: true, ovulation: true, phase: 'ovulatory' });
    expect(marks['2026-07-07']).toEqual({ fertile: true, phase: 'ovulatory' });
    expect(marks['2026-07-08']).toEqual({ phase: 'luteal' });
    expect(marks['2026-07-19']).toEqual({ phase: 'luteal' });
    for (const date of ['2026-07-20', '2026-07-21', '2026-07-22', '2026-07-23', '2026-07-24']) {
      expect(marks[date]).toEqual({ predictedPeriod: true, phase: 'menstrual' });
    }
    expect(marks['2026-07-25']).toEqual({ phase: 'follicular' });
  });

  it('projects the fertile window of later cycles and stops after 3 projected cycles', () => {
    const marks = calendarMarks(sixRegular, '2026-07-28', '2026-10-13', TODAY);
    // Cycle starting 07-20: ovulation 08-03, fertile 07-29..08-04.
    expect(marks['2026-07-28'].fertile).toBeUndefined();
    expect(marks['2026-07-29'].fertile).toBe(true);
    expect(marks['2026-08-03'].ovulation).toBe(true);
    expect(marks['2026-08-04'].fertile).toBe(true);
    expect(marks['2026-08-05'].fertile).toBeUndefined();
    // Last projected cycle (09-14 → 10-12): ovulation 09-28.
    expect(marks['2026-09-28'].ovulation).toBe(true);
    expect(marks['2026-10-11']).toEqual({ phase: 'luteal' });
    expect(marks['2026-10-12']).toEqual({});
    expect(marks['2026-10-13']).toEqual({});
  });

  it('marks the remaining days of an ongoing period as predicted', () => {
    const days = [...sixRegular, ...run('2026-07-20', 2, 'heavy')];
    const marks = calendarMarks(days, '2026-07-20', '2026-07-25', '2026-07-21');
    expect(marks['2026-07-20']).toEqual({ logged: 'heavy', phase: 'menstrual' });
    expect(marks['2026-07-21']).toEqual({ logged: 'heavy', phase: 'menstrual' });
    expect(marks['2026-07-22']).toEqual({ predictedPeriod: true, phase: 'menstrual' });
    expect(marks['2026-07-24']).toEqual({ predictedPeriod: true, phase: 'menstrual' });
    expect(marks['2026-07-25']).toEqual({ phase: 'follicular' });
  });

  it('makes no projections while the period is late', () => {
    const marks = calendarMarks(sixRegular, '2026-07-22', '2026-08-20', '2026-07-23');
    expect(marks['2026-07-23']).toEqual({ phase: 'luteal' });
    for (const [date, mark] of Object.entries(marks)) {
      if (date > '2026-07-23') expect(mark).toEqual({});
    }
  });

  it('ignores future-dated logs', () => {
    const days = [...sixRegular, { date: '2026-07-05', flow: 'heavy' as const }];
    const marks = calendarMarks(days, '2026-07-05', '2026-07-05', TODAY);
    expect(marks['2026-07-05'].logged).toBeUndefined();
  });

  it('spans the year boundary and a leap day', () => {
    const yearEnd = calendarMarks(
      history(['2026-11-08', '2026-12-06']),
      '2026-12-30',
      '2027-01-04',
      '2026-12-10',
    );
    expect(Object.keys(yearEnd)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
    ]);
    expect(yearEnd['2027-01-03']).toEqual({ predictedPeriod: true, phase: 'menstrual' });
    expect(yearEnd['2027-01-02']).toEqual({ phase: 'luteal' });

    const leap = calendarMarks(
      history(['2028-01-04', '2028-02-01']),
      '2028-02-28',
      '2028-03-01',
      '2028-02-10',
    );
    expect(Object.keys(leap)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
    expect(leap['2028-02-29']).toEqual({ predictedPeriod: true, phase: 'menstrual' });
  });
});

describe('PHASE_INFO', () => {
  it('has a label, short advice and a tip for every phase', () => {
    expect(Object.fromEntries(Object.entries(PHASE_INFO).map(([k, v]) => [k, v.label]))).toEqual({
      menstrual: 'Menstrual',
      follicular: 'Follicular',
      ovulatory: 'Ovulatory',
      luteal: 'Luteal',
    });
    expect(PHASE_INFO.menstrual.shortAdvice).toBe('Go easy today');
    expect(PHASE_INFO.follicular.shortAdvice).toBe('Energy building: good for progress');
    expect(PHASE_INFO.ovulatory.shortAdvice).toBe('Peak energy: warm up well');
    expect(PHASE_INFO.luteal.shortAdvice).toBe('Steady and moderate');
    for (const info of Object.values(PHASE_INFO)) expect(info.tip.length).toBeGreaterThan(0);
  });
});
