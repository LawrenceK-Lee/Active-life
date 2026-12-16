import { dayPart, greeting, longDateLabel } from './greeting';

describe('dayPart', () => {
  it.each([
    [0, 'Evening'],
    [4, 'Evening'],
    [5, 'Morning'],
    [11, 'Morning'],
    [12, 'Afternoon'],
    [16, 'Afternoon'],
    [17, 'Evening'],
    [23, 'Evening'],
  ])('hour %i → %s', (hour, part) => {
    expect(dayPart(hour)).toBe(part);
  });
});

describe('greeting', () => {
  it('adds the @username when known', () => {
    expect(greeting(9, 'lia')).toBe('Morning, @lia');
    expect(greeting(14, null)).toBe('Afternoon');
  });
});

describe('longDateLabel', () => {
  it('formats weekday, day and short month', () => {
    expect(longDateLabel('2026-12-17')).toBe('Thursday 17 Dec');
    expect(longDateLabel('2026-12-14')).toBe('Monday 14 Dec');
    expect(longDateLabel('2027-01-03')).toBe('Sunday 3 Jan');
  });
});
