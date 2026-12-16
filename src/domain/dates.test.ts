import { addDays, diffDays, fromDayNumber, isValidIsoDate, toDayNumber } from '@/domain/dates';

describe('isValidIsoDate', () => {
  it.each(['2026-01-01', '2024-02-29', '2000-02-29', '1999-12-31', '0001-01-01'])(
    'accepts %s',
    (value) => {
      expect(isValidIsoDate(value)).toBe(true);
    },
  );

  it.each([
    '2026-02-29', // not a leap year
    '1900-02-29', // century, not divisible by 400
    '2026-02-30',
    '2026-04-31',
    '2026-13-01',
    '2026-00-10',
    '2026-01-00',
    '2026-1-01',
    '26-01-01',
    '2026-01-01T00:00:00Z',
    ' 2026-01-01',
    '',
  ])('rejects %j', (value) => {
    expect(isValidIsoDate(value)).toBe(false);
  });
});

describe('toDayNumber / fromDayNumber', () => {
  it('uses 1970-01-01 as day 0', () => {
    expect(toDayNumber('1970-01-01')).toBe(0);
    expect(toDayNumber('1970-01-02')).toBe(1);
    expect(toDayNumber('1969-12-31')).toBe(-1);
  });

  it('matches the UTC epoch day for known dates', () => {
    expect(toDayNumber('2000-03-01')).toBe(Date.UTC(2000, 2, 1) / 86_400_000);
    expect(toDayNumber('2026-12-16')).toBe(Date.UTC(2026, 11, 16) / 86_400_000);
  });

  it('round-trips every day across several years, including leap years', () => {
    const start = toDayNumber('2023-01-01');
    const end = toDayNumber('2029-01-01');
    for (let n = start; n <= end; n++) {
      expect(toDayNumber(fromDayNumber(n))).toBe(n);
    }
  });

  it('throws on invalid input', () => {
    expect(() => toDayNumber('2026-02-30')).toThrow(RangeError);
    expect(() => fromDayNumber(1.5)).toThrow(RangeError);
    expect(() => fromDayNumber(toDayNumber('9999-12-31') + 1)).toThrow(RangeError);
  });
});

describe('addDays', () => {
  it('crosses the year boundary', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('handles leap days', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });

  it('is unaffected by DST transitions', () => {
    // EU and US clock changes in 2026.
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02');
  });

  it('returns the same date for 0', () => {
    expect(addDays('2026-06-15', 0)).toBe('2026-06-15');
  });
});

describe('diffDays', () => {
  it('is a − b', () => {
    expect(diffDays('2026-01-29', '2026-01-01')).toBe(28);
    expect(diffDays('2026-01-01', '2026-01-29')).toBe(-28);
    expect(diffDays('2026-05-05', '2026-05-05')).toBe(0);
  });

  it('counts across a leap February and a year boundary', () => {
    expect(diffDays('2028-03-01', '2028-02-01')).toBe(29);
    expect(diffDays('2027-03-01', '2027-02-01')).toBe(28);
    expect(diffDays('2027-01-05', '2026-12-20')).toBe(16);
  });
});
