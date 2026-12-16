import { ATTRIBUTION, BULK_PROVIDERS, isBulkProvider, providersForCountry } from '../providers.ts';
import { PROVIDERS, cleanNutrients, cleanPortions, parseRef, toNumber } from '../types.ts';

describe('providersForCountry', () => {
  it.each([
    ['US', ['usda', 'off']],
    ['CA', ['cnf', 'off']],
    ['GB', ['cofid', 'off']],
    ['AU', ['afcd', 'off']],
    ['NZ', ['afcd', 'off']],
    ['FR', ['off', 'usda']],
    ['DE', ['off', 'usda']],
  ])('%s → %j', (country, expected) => {
    expect(providersForCountry(country)).toEqual(expected);
  });

  it('is case-insensitive and treats UK as GB', () => {
    expect(providersForCountry('gb')).toEqual(['cofid', 'off']);
    expect(providersForCountry(' uk ')).toEqual(['cofid', 'off']);
  });

  it('falls back to Open Food Facts then USDA without a country', () => {
    expect(providersForCountry(null)).toEqual(['off', 'usda']);
    expect(providersForCountry(undefined)).toEqual(['off', 'usda']);
    expect(providersForCountry('')).toEqual(['off', 'usda']);
  });
});

describe('provider metadata', () => {
  it('marks the imported datasets as bulk', () => {
    expect([...BULK_PROVIDERS].sort()).toEqual(['afcd', 'cnf', 'cofid']);
    expect(isBulkProvider('usda')).toBe(false);
    expect(isBulkProvider('off')).toBe(false);
  });

  it('has attribution text for every provider', () => {
    for (const p of PROVIDERS) expect(ATTRIBUTION[p].length).toBeGreaterThan(20);
  });
});

describe('shared helpers', () => {
  it('parses refs', () => {
    expect(parseRef('usda:171515')).toEqual({ provider: 'usda', id: '171515' });
    expect(parseRef('cofid:18-323')).toEqual({ provider: 'cofid', id: '18-323' });
    expect(parseRef('nope:1')).toBeNull();
    expect(parseRef('usda:')).toBeNull();
    expect(parseRef('171515')).toBeNull();
  });

  it('parses numbers strictly', () => {
    expect(toNumber('1,234.5')).toBe(1234.5);
    expect(toNumber(' 2 ')).toBe(2);
    expect(toNumber('1e-3')).toBe(0.001);
    expect(toNumber('N')).toBeNull();
    expect(toNumber('12abc')).toBeNull();
    expect(toNumber(NaN)).toBeNull();
    expect(toNumber(undefined)).toBeNull();
  });

  it('cleans nutrients and portions', () => {
    expect(cleanNutrients({ kcal: 114.640469849556, protein_g: 120 })).toMatchObject({
      kcal: 114.64,
      protein_g: null,
      iron_mg: null,
    });
    expect(
      cleanPortions([
        { label: ' 1  cup ', grams: 128 },
        { label: '1 cup', grams: 130 },
        { label: 'zero', grams: 0 },
        { label: '', grams: 10 },
      ]),
    ).toEqual([{ label: '1 cup', grams: 128 }]);
  });
});
