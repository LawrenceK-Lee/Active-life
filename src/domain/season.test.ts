import { seasonFor } from '@/domain/season';

const d = (month: number, day: number) => new Date(2026, month - 1, day);

describe('seasonFor', () => {
  it.each([
    [1, 15, 'winter'],
    [4, 15, 'spring'],
    [7, 15, 'summer'],
    [10, 15, 'autumn'],
  ] as const)('north: month %i → %s', (month, day, expected) => {
    expect(seasonFor(d(month, day), 'north')).toBe(expected);
  });

  it.each([
    [1, 15, 'summer'],
    [4, 15, 'autumn'],
    [7, 15, 'winter'],
    [10, 15, 'spring'],
  ] as const)('south: month %i → %s', (month, day, expected) => {
    expect(seasonFor(d(month, day), 'south')).toBe(expected);
  });

  it.each([
    // [month, day, north, south] at each meteorological boundary
    [2, 28, 'winter', 'summer'],
    [3, 1, 'spring', 'autumn'],
    [5, 31, 'spring', 'autumn'],
    [6, 1, 'summer', 'winter'],
    [8, 31, 'summer', 'winter'],
    [9, 1, 'autumn', 'spring'],
    [11, 30, 'autumn', 'spring'],
    [12, 1, 'winter', 'summer'],
    [12, 31, 'winter', 'summer'],
  ] as const)('boundary %i/%i → north %s, south %s', (month, day, north, south) => {
    expect(seasonFor(d(month, day), 'north')).toBe(north);
    expect(seasonFor(d(month, day), 'south')).toBe(south);
  });

  it('handles 29 February in a leap year', () => {
    expect(seasonFor(new Date(2028, 1, 29), 'north')).toBe('winter');
    expect(seasonFor(new Date(2028, 1, 29), 'south')).toBe('summer');
  });
});
