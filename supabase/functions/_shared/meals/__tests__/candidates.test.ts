import { emptyNutrients, type FoodHit } from '../../nutrition/types.ts';
import { usdaMealSearchUrl } from '../../nutrition/usda.ts';
import { mealCandidatesFromHits, parseMealRequest, servingPortion } from '../candidates.ts';

function hit(over: Partial<FoodHit>): FoodHit {
  return {
    ref: 'usda:1',
    name: 'Cheeseburger',
    provider: 'usda',
    nutrients: {
      ...emptyNutrients(),
      kcal: 250,
      protein_g: 13,
      carbs_g: 30,
      fat_g: 10,
      iron_mg: 2,
    },
    portions: [{ label: '1 sandwich', grams: 200 }],
    ...over,
  };
}

describe('servingPortion', () => {
  it('prefers a whole-item serving over small measures', () => {
    expect(
      servingPortion([
        { label: '1 oz', grams: 28 },
        { label: '1 tbsp', grams: 15 },
        { label: '1 burrito', grams: 310 },
      ]),
    ).toEqual({ label: '1 burrito', grams: 310 });
    expect(servingPortion([{ label: '1 BURGER (219 g)', grams: 219 }])?.grams).toBe(219);
    expect(servingPortion([{ label: '1 cup', grams: 240 }])).toBeNull();
    expect(servingPortion(undefined)).toBeNull();
  });
});

describe('mealCandidatesFromHits', () => {
  it('scales per-100 g nutrients to one serving and title-cases shouty branded names', () => {
    const [c] = mealCandidatesFromHits([
      hit({ name: 'DOUBLE CHEESEBURGER', brand: 'BURGER PLACE' }),
    ]);
    expect(c).toEqual({
      name: 'Double Cheeseburger',
      brand: 'Burger Place',
      serving: '1 sandwich (200 g)',
      nutrition: { kcal: 500, protein_g: 26, carbs_g: 60, fat_g: 20, iron_mg: 4 },
      sourceUrl: null,
      basis: 'published',
      provider: 'usda',
    });
  });

  it('skips hits without a serving size or calories, and respects the limit', () => {
    const hits = [
      hit({ portions: [] }),
      hit({ nutrients: { ...emptyNutrients(), protein_g: 3 } }),
      hit({ ref: 'off:1', provider: 'off' }),
      hit({}),
    ];
    const out = mealCandidatesFromHits(hits, 1);
    expect(out).toHaveLength(1);
    expect(out[0].provider).toBe('off');
  });
});

describe('parseMealRequest', () => {
  it('normalises the query and country', () => {
    expect(parseMealRequest({ query: '  big   mac ', country: 'au', web: true })).toEqual({
      ok: true,
      value: { query: 'big mac', country: 'AU', web: true },
    });
    expect(parseMealRequest({ query: 'pho', country: 'Australia' })).toEqual({
      ok: true,
      value: { query: 'pho', country: null, web: false },
    });
  });

  it('refuses empty or long queries', () => {
    expect(parseMealRequest({ query: ' ' }).ok).toBe(false);
    expect(parseMealRequest({ query: 'x'.repeat(121) }).ok).toBe(false);
    expect(parseMealRequest('pho').ok).toBe(false);
  });
});

it('USDA meal search covers branded and fast-food survey foods', () => {
  const url = new URL(usdaMealSearchUrl('big mac', 10, 'KEY'));
  expect(url.searchParams.get('dataType')).toBe('Branded,Survey (FNDDS)');
  expect(url.searchParams.get('pageSize')).toBe('10');
});
