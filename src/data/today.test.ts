import { todayIso } from './today';

describe('todayIso', () => {
  afterEach(() => jest.useRealTimers());

  it('uses the local calendar date of the mocked clock', () => {
    // 00:15 local time on 1 Jan: a UTC-based date would be 31 Dec in any zone east of UTC.
    jest.useFakeTimers().setSystemTime(new Date(2026, 0, 1, 0, 15));
    expect(todayIso()).toBe('2026-01-01');
  });

  it('stays on the local day late in the evening', () => {
    // 23:45 local time: a UTC-based date would be the next day in any zone west of UTC.
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 31, 23, 45));
    expect(todayIso()).toBe('2026-12-31');
  });

  it('reads local getters, not toISOString', () => {
    const fake = {
      getFullYear: () => 2026,
      getMonth: () => 1,
      getDate: () => 3,
      toISOString: () => '2026-02-02T23:00:00.000Z',
    } as unknown as Date;
    expect(todayIso(fake)).toBe('2026-02-03');
  });
});
