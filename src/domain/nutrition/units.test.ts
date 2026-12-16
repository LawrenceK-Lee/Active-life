import { densityFromPortions, isUnit, matchPortion, toGrams, UNITS } from './units';

describe('toGrams', () => {
  it('converts mass units', () => {
    expect(toGrams(300, 'g')).toBe(300);
    expect(toGrams(1.5, 'kg')).toBe(1500);
    expect(toGrams(500, 'mg')).toBeCloseTo(0.5);
    expect(toGrams(1, 'oz')).toBeCloseTo(28.35, 2);
    expect(toGrams(1, 'lb')).toBeCloseTo(453.59, 2);
  });

  it('converts metric volumes with density 1 by default', () => {
    expect(toGrams(100, 'ml')).toBe(100);
    expect(toGrams(1, 'l')).toBe(1000);
    expect(toGrams(1, 'tsp')).toBe(5);
    expect(toGrams(1, 'tbsp')).toBe(15);
    expect(toGrams(1, 'cup')).toBe(250);
  });

  it('applies a density to volumes but not to masses', () => {
    expect(toGrams(1, 'tbsp', null, 0.92)).toBeCloseTo(13.8);
    expect(toGrams(2, 'cup', [], 0.5)).toBe(250);
    expect(toGrams(10, 'g', null, 0.5)).toBe(10);
    // Invalid densities fall back to water.
    expect(toGrams(10, 'ml', null, 0)).toBe(10);
    expect(toGrams(10, 'ml', null, Number.NaN)).toBe(10);
  });

  it('uses the matching portion for piece and serving', () => {
    const portions = [
      { label: '100 ml', grams: 95 },
      { label: '1 medium', grams: 182 },
      { label: '1 serving', grams: 120 },
    ];
    expect(toGrams(2, 'piece', portions)).toBe(364);
    expect(toGrams(1, 'serving', portions)).toBe(120);
  });

  it('divides a multi-count portion by its count', () => {
    expect(toGrams(1, 'piece', [{ label: '2 slices', grams: 50 }])).toBe(25);
  });

  it('returns null for unknown conversions', () => {
    expect(toGrams(1, 'piece')).toBeNull();
    expect(toGrams(1, 'piece', [{ label: '100 ml', grams: 92 }])).toBeNull();
    expect(toGrams(1, 'serving', [{ label: '1 medium', grams: 100 }])).toBeNull();
    expect(toGrams(1, 'pinch')).toBeNull();
    expect(toGrams(1, null)).toBeNull();
    expect(toGrams(null, 'g')).toBeNull();
    expect(toGrams(-1, 'g')).toBeNull();
    expect(toGrams(Number.NaN, 'g')).toBeNull();
  });

  it('handles zero', () => {
    expect(toGrams(0, 'tbsp')).toBe(0);
  });
});

describe('matchPortion', () => {
  it('prefers medium over other count portions', () => {
    const p = matchPortion('piece', [
      { label: '1 large', grams: 220 },
      { label: '1 medium', grams: 180 },
    ]);
    expect(p?.grams).toBe(180);
  });

  it('falls back to any "1 <thing>" count for a piece', () => {
    expect(matchPortion('piece', [{ label: '1 individual container', grams: 15 }])?.grams).toBe(15);
  });

  it('ignores mass and volume labels', () => {
    expect(matchPortion('piece', [{ label: '55 g', grams: 55 }])).toBeNull();
    expect(matchPortion('serving', [{ label: '1 cup serving', grams: 240 }])).toBeNull();
  });
});

describe('densityFromPortions', () => {
  it('derives g/ml from the largest volume portion', () => {
    expect(densityFromPortions([{ label: '100 ml', grams: 92 }])).toBeCloseTo(0.92);
    expect(
      densityFromPortions([
        { label: '15 ml', grams: 13 },
        { label: '250 ml', grams: 230 },
      ]),
    ).toBeCloseTo(0.92);
    expect(densityFromPortions([{ label: '1 tbsp', grams: 14 }])).toBeCloseTo(14 / 15);
  });

  it('returns null without a volume portion', () => {
    expect(densityFromPortions([{ label: '1 medium', grams: 100 }])).toBeNull();
    expect(densityFromPortions([])).toBeNull();
    expect(densityFromPortions(undefined)).toBeNull();
  });
});

describe('isUnit', () => {
  it('accepts every listed unit only', () => {
    for (const u of UNITS) expect(isUnit(u)).toBe(true);
    expect(isUnit('pinch')).toBe(false);
    expect(isUnit(1)).toBe(false);
  });
});
