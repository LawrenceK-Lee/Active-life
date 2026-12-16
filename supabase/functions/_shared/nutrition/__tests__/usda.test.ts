// Fixtures: trimmed real responses from api.nal.usda.gov (FoodData Central, public domain).
import { normaliseUsdaFood, normaliseUsdaSearch, usdaFoodUrl, usdaSearchUrl } from '../usda.ts';
import { ATTRIBUTION } from '../providers.ts';
import searchFixture from './fixtures/usda-search.json';
import srLegacyFixture from './fixtures/usda-food-171515.json';
import foundationFixture from './fixtures/usda-food-2759004.json';

describe('USDA search', () => {
  const hits = normaliseUsdaSearch(searchFixture);

  it('maps each food to a usda:<fdcId> hit', () => {
    expect(hits.map((h) => h.ref)).toEqual(['usda:2759004', 'usda:2705964', 'usda:171515']);
    expect(hits.every((h) => h.provider === 'usda')).toBe(true);
    expect(hits[1].name).toBe('Chicken breast, rotisserie, skin not eaten');
  });

  it('reads per-100 g nutrients, including iron', () => {
    expect(hits[1].nutrients).toMatchObject({
      kcal: 144,
      protein_g: 28.04,
      fat_g: 3.57,
      iron_mg: 0.46,
    });
    expect(hits[2].nutrients).toMatchObject({ kcal: 263, iron_mg: 1.11, sodium_mg: 536 });
  });

  it('falls back to Atwater energy and leaves missing nutrients null', () => {
    // Foundation foods often have no "Energy (208)", only Atwater general factors (957).
    expect(hits[0].nutrients?.kcal).toBe(100);
    expect(hits[0].nutrients?.iron_mg).toBeNull();
    expect(hits[0].nutrients?.vitamin_c_mg).toBeNull();
  });

  it('turns food measures into portions, skipping "Quantity not specified"', () => {
    expect(hits[1].portions).toEqual(
      expect.arrayContaining([
        { label: '1 oz, cooked', grams: 28.35 },
        { label: '1 large or thick slice', grams: 85 },
      ]),
    );
    expect(hits[1].portions?.some((p) => /quantity not specified/i.test(p.label))).toBe(false);
    expect(hits[0].portions).toEqual([]);
  });

  it('honours the limit and ignores junk payloads', () => {
    expect(normaliseUsdaSearch(searchFixture, 1)).toHaveLength(1);
    expect(normaliseUsdaSearch(null)).toEqual([]);
    expect(normaliseUsdaSearch({ foods: [{ fdcId: 1 }, 'x'] })).toEqual([]);
  });
});

describe('USDA food detail', () => {
  it('normalises an SR Legacy food with all twelve nutrients and portions', () => {
    const d = normaliseUsdaFood(srLegacyFixture);
    expect(d.ref).toBe('usda:171515');
    expect(d.attribution).toBe(ATTRIBUTION.usda);
    expect(d.nutrients).toEqual({
      kcal: 263,
      protein_g: 14.73,
      carbs_g: 15.01,
      fat_g: 15.75,
      fibre_g: 1.1,
      sugar_g: 0.37,
      sat_fat_g: 3.26,
      sodium_mg: 536,
      iron_mg: 1.11,
      calcium_mg: 19,
      magnesium_mg: 23,
      vitamin_c_mg: 0.8,
    });
    expect(d.portions).toEqual([
      { label: '3 oz', grams: 85 },
      { label: '1 piece', grams: 15 },
      { label: '4 pieces', grams: 62 },
    ]);
  });

  it('handles a Foundation food without kcal (208), iron or portions', () => {
    const d = normaliseUsdaFood(foundationFixture);
    expect(d.nutrients.kcal).toBe(100.296);
    expect(d.nutrients.protein_g).toBe(16.438);
    expect(d.nutrients.sugar_g).toBe(1.14); // "Sugars, Total" (269.3)
    expect(d.nutrients.iron_mg).toBeNull();
    expect(d.portions).toEqual([]);
  });

  it('derives kcal from kJ when only kJ is given, and converts units', () => {
    const d = normaliseUsdaFood({
      fdcId: 1,
      description: 'Test food',
      foodNutrients: [
        { nutrient: { number: '268', unitName: 'kJ' }, amount: 418.4 },
        { nutrient: { number: '303', unitName: 'UG' }, amount: 1500 },
        { number: '203', unitName: 'MG', amount: 2500 }, // abridged shape
      ],
    });
    expect(d.nutrients.kcal).toBe(100);
    expect(d.nutrients.iron_mg).toBe(1.5);
    expect(d.nutrients.protein_g).toBe(2.5);
  });

  it('throws on a payload that is not a food', () => {
    expect(() => normaliseUsdaFood({ error: 'not found' })).toThrow();
  });

  it('builds API URLs with the key and generic data types', () => {
    const url = new URL(usdaSearchUrl('chicken breast', 10, 'DEMO_KEY'));
    expect(url.pathname).toBe('/fdc/v1/foods/search');
    expect(url.searchParams.get('query')).toBe('chicken breast');
    expect(url.searchParams.get('pageSize')).toBe('10');
    expect(url.searchParams.get('dataType')).toBe('Foundation,SR Legacy,Survey (FNDDS)');
    expect(url.search).not.toContain('+'); // FDC answers 400 to "SR+Legacy"
    expect(url.search).toContain('SR%20Legacy');
    expect(usdaFoodUrl('171515', 'K')).toBe(
      'https://api.nal.usda.gov/fdc/v1/food/171515?api_key=K',
    );
  });
});
