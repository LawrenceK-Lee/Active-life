import {
  buildMonthCells,
  cycleDayOn,
  cycleLine,
  mealsLine,
  monthTitle,
  shortDayHeading,
  tintFor,
  workoutLine,
  type DayLogEntry,
} from './calendarDays';

const entry = (date: string, over: Partial<DayLogEntry> = {}): DayLogEntry => ({
  date,
  workoutCount: 0,
  totalSets: 0,
  workoutMinutes: 0,
  planFinalised: false,
  planKcal: null,
  cycleFlow: null,
  ...over,
});

const cell = (weeks: ReturnType<typeof buildMonthCells>, date: string) =>
  weeks.flat().find((c) => c.date === date)!;

describe('buildMonthCells', () => {
  const log = [
    entry('2026-12-12', {
      workoutCount: 1,
      totalSets: 14,
      workoutMinutes: 48,
      planFinalised: true,
    }),
    entry('2026-12-15', { cycleFlow: 'medium' }),
    entry('2026-11-30', { workoutCount: 2 }),
    entry('2026-12-02', { planFinalised: false, planKcal: 1500 }),
  ];
  const marks = {
    '2026-12-15': { logged: 'medium' as const },
    '2026-12-20': { predictedPeriod: true },
    '2026-12-05': { fertile: true },
  };

  it('sets workout and meal dots from the log', () => {
    const weeks = buildMonthCells({
      year: 2026,
      month: 12,
      today: '2026-12-17',
      log,
      cycleMarks: marks,
    });
    const d12 = cell(weeks, '2026-12-12');
    expect(d12.workout).toBe(true);
    expect(d12.mealsFinalised).toBe(true);
    expect(d12.accessibilityLabel).toBe('12 December, workout done, meals finalised');
    // A plan that isn't finalised gets no dot.
    expect(cell(weeks, '2026-12-02').mealsFinalised).toBe(false);
  });

  it('keeps out-of-month days with their dots but marks them inMonth false', () => {
    const weeks = buildMonthCells({
      year: 2026,
      month: 12,
      today: '2026-12-17',
      log,
      cycleMarks: null,
    });
    const nov30 = cell(weeks, '2026-11-30');
    expect(nov30.inMonth).toBe(false);
    expect(nov30.workout).toBe(true);
    expect(cell(weeks, '2026-12-01').inMonth).toBe(true);
  });

  it('marks today', () => {
    const weeks = buildMonthCells({
      year: 2026,
      month: 12,
      today: '2026-12-17',
      log,
      cycleMarks: null,
    });
    expect(cell(weeks, '2026-12-17').isToday).toBe(true);
    expect(cell(weeks, '2026-12-17').accessibilityLabel).toBe('17 December, today');
  });

  it('tints period, predicted and fertile days when cycle tracking is on', () => {
    const weeks = buildMonthCells({
      year: 2026,
      month: 12,
      today: '2026-12-17',
      log,
      cycleMarks: marks,
    });
    expect(cell(weeks, '2026-12-15').tint).toBe('period');
    expect(cell(weeks, '2026-12-15').accessibilityLabel).toBe('15 December, period');
    expect(cell(weeks, '2026-12-20').tint).toBe('predicted');
    expect(cell(weeks, '2026-12-05').tint).toBe('fertile');
  });

  it('has no tints at all when cycle tracking is off (marks null), even with logged flow', () => {
    const weeks = buildMonthCells({
      year: 2026,
      month: 12,
      today: '2026-12-17',
      log,
      cycleMarks: null,
    });
    expect(weeks.flat().every((c) => c.tint === null)).toBe(true);
    expect(cell(weeks, '2026-12-15').accessibilityLabel).toBe('15 December');
  });
});

describe('tintFor', () => {
  it('prefers a logged period, ignores spotting and none', () => {
    expect(tintFor({ logged: 'heavy', fertile: true })).toBe('period');
    expect(tintFor({ logged: 'spotting' })).toBeNull();
    expect(tintFor({ logged: 'none' })).toBeNull();
    expect(tintFor({ predictedPeriod: true, fertile: true })).toBe('predicted');
    expect(tintFor(undefined)).toBeNull();
  });
});

describe('monthTitle', () => {
  it('adds the year only outside the current year', () => {
    expect(monthTitle(2026, 12, '2026-12-17')).toBe('December');
    expect(monthTitle(2027, 1, '2026-12-17')).toBe('January 2027');
  });
});

describe('day detail copy', () => {
  it('formats workout and meals lines', () => {
    expect(workoutLine('Upper body', 48, 14)).toBe('Upper body · 48 min · 14 sets');
    expect(workoutLine('Workout', 5, 1)).toBe('Workout · 5 min · 1 set');
    expect(mealsLine(true, 1980, 118.4)).toBe('Meals finalised · 1,980 kcal · P 118 g');
    expect(mealsLine(false, null, null)).toBe('Meals planned');
  });

  it('shows "<1 min" for a session under a minute with sets', () => {
    expect(workoutLine('Push B', 0, 2)).toBe('Push B · <1 min · 2 sets');
    expect(workoutLine('Push B', 0, 0)).toBe('Push B · 0 min · 0 sets');
  });

  it('formats the cycle line, skipping unknown parts', () => {
    expect(cycleLine({ phaseLabel: 'Luteal', cycleDay: 26, flow: null, extras: ['Tired'] })).toBe(
      'Luteal · day 26 · Tired',
    );
    expect(cycleLine({ phaseLabel: null, cycleDay: null, flow: 'medium', extras: [] })).toBe(
      'medium flow',
    );
    expect(cycleLine({ phaseLabel: null, cycleDay: null, flow: 'none', extras: [] })).toBeNull();
  });

  it('formats the heading', () => {
    expect(shortDayHeading('2026-12-12')).toBe('Sat 12 Dec');
    expect(shortDayHeading('2026-12-11')).toBe('Fri 11 Dec');
  });
});

describe('cycleDayOn', () => {
  const days = [
    { date: '2026-11-01', flow: 'medium' as const },
    { date: '2026-11-02', flow: 'light' as const },
    { date: '2026-11-29', flow: 'heavy' as const },
    { date: '2026-11-30', flow: 'medium' as const },
  ];
  it('counts from the latest period start on or before the date', () => {
    expect(cycleDayOn(days, '2026-11-01', '2026-12-17')).toBe(1);
    expect(cycleDayOn(days, '2026-11-28', '2026-12-17')).toBe(28);
    expect(cycleDayOn(days, '2026-12-12', '2026-12-17')).toBe(14);
  });
  it('is null before the first period and for future dates', () => {
    expect(cycleDayOn(days, '2026-10-15', '2026-12-17')).toBeNull();
    expect(cycleDayOn(days, '2026-12-20', '2026-12-17')).toBeNull();
  });
});
