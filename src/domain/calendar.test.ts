import {
  daysInMonth,
  formatDayMonth,
  monthGrid,
  monthGridRange,
  shiftMonth,
  weekdayMondayFirst,
} from './calendar';

describe('monthGrid', () => {
  it('starts weeks on Monday and pads with neighbouring months (Dec 2026)', () => {
    const weeks = monthGrid(2026, 12);
    // 1 Dec 2026 is a Tuesday, 31 Dec a Thursday.
    expect(weeks[0][0]).toEqual({ date: '2026-11-30', inMonth: false });
    expect(weeks[0][1]).toEqual({ date: '2026-12-01', inMonth: true });
    expect(weeks).toHaveLength(5);
    expect(weeks[4][3]).toEqual({ date: '2026-12-31', inMonth: true });
    expect(weeks[4][6]).toEqual({ date: '2027-01-03', inMonth: false });
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('every row starts on a Monday and the days are consecutive', () => {
    const weeks = monthGrid(2027, 3);
    const flat = weeks.flat();
    weeks.forEach((w) => expect(weekdayOf(w[0].date)).toBe(0));
    flat.slice(1).forEach((c, i) => {
      const prev = new Date(flat[i].date + 'T00:00:00Z').getTime();
      expect(new Date(c.date + 'T00:00:00Z').getTime() - prev).toBe(86_400_000);
    });
    expect(flat.filter((c) => c.inMonth)).toHaveLength(31);
  });

  it('handles a 4-row February and a 6-row month', () => {
    // Feb 2027 starts on Monday and has 28 days.
    expect(monthGrid(2027, 2)).toHaveLength(4);
    // Aug 2027 starts on Sunday and has 31 days.
    expect(monthGrid(2027, 8)).toHaveLength(6);
  });

  it('gives the grid range', () => {
    expect(monthGridRange(2026, 12)).toEqual(['2026-11-30', '2027-01-03']);
  });
});

function weekdayOf(iso: string) {
  return weekdayMondayFirst(iso);
}

describe('month helpers', () => {
  it('weekdayMondayFirst', () => {
    expect(weekdayMondayFirst('1970-01-01')).toBe(3); // Thursday
    expect(weekdayMondayFirst('2026-12-14')).toBe(0); // Monday
    expect(weekdayMondayFirst('2026-12-20')).toBe(6); // Sunday
    expect(weekdayMondayFirst('1969-12-29')).toBe(0); // Monday before the epoch
  });

  it('daysInMonth including leap years', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(daysInMonth(2026, 4)).toBe(30);
  });

  it('shiftMonth wraps years', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 6, -18)).toEqual({ year: 2024, month: 12 });
  });

  it('formatDayMonth', () => {
    expect(formatDayMonth('2027-01-13')).toBe('13 Jan');
    expect(formatDayMonth('2026-12-01')).toBe('1 Dec');
  });
});
