// Fixtures: trimmed real responses from search.openfoodfacts.org and world.openfoodfacts.org
// (Open Food Facts, ODbL).
import {
  OFF_USER_AGENT,
  OffNotFoundError,
  normaliseOffProduct,
  normaliseOffSearch,
  offProductUrl,
  offSearchUrl,
} from '../off.ts';
import { ATTRIBUTION } from '../providers.ts';
import searchFixture from './fixtures/off-search.json';
import ironProduct from './fixtures/off-product-0038000200748.json';
import preparedOnlyProduct from './fixtures/off-product-0038000271021.json';

describe('Open Food Facts search', () => {
  const hits = normaliseOffSearch(searchFixture);

  it('keeps only named products with nutrition data', () => {
    // The fixture has 5 hits: one without name or nutriments, one without nutriments,
    // and one whose only name is the English one.
    expect(hits.map((h) => h.ref)).toEqual([
      'off:0233841036611',
      'off:2226751012415',
      'off:4056489562788',
    ]);
    expect(hits[2].name).toBe('Fresh Class A, Irish free range chicken breast fillets');
    expect(hits[2].brand).toBe('Fresh Class A');
  });

  it('reads per-100 g values and converts sodium from g to mg', () => {
    expect(hits[0].nutrients).toMatchObject({
      kcal: 98.2,
      protein_g: 21.4,
      fat_g: 0.893,
      sat_fat_g: 0,
      sodium_mg: 67,
      iron_mg: null,
    });
    expect(hits[1].nutrients?.kcal).toBe(114.64);
  });

  it('turns brand tags into readable brands and servings into portions', () => {
    expect(hits[0].brand).toBe('Kirkland');
    expect(hits[1].brand).toBe("Butcher's Speciality");
    expect(hits[0].portions).toEqual([
      { label: '4 ounces (112 grams)', grams: 112 },
      { label: '1 pack (4762.7 g)', grams: 4762.72 },
    ]);
  });

  it('honours the limit and ignores junk payloads', () => {
    expect(normaliseOffSearch(searchFixture, 1)).toHaveLength(1);
    expect(normaliseOffSearch({ errors: [] })).toEqual([]);
  });
});

describe('Open Food Facts product', () => {
  it('converts iron, calcium and vitamin C from g to mg per 100 g', () => {
    const d = normaliseOffProduct(ironProduct);
    expect(d.ref).toBe('off:0038000200748');
    expect(d.attribution).toBe(ATTRIBUTION.off);
    expect(d.nutrients).toEqual({
      kcal: 358.974,
      protein_g: expect.any(Number),
      carbs_g: expect.any(Number),
      fat_g: expect.any(Number),
      fibre_g: 7.692,
      sugar_g: expect.any(Number),
      sat_fat_g: expect.any(Number),
      sodium_mg: 641.026,
      iron_mg: 27.69,
      calcium_mg: 26,
      magnesium_mg: null,
      vitamin_c_mg: 15.4,
    });
    expect(d.portions).toEqual([
      { label: '1 1/4 cup (39 g)', grams: 39 },
      { label: '1 pack (331 g)', grams: 331 },
    ]);
  });

  it('ignores "prepared" values: a product with only those has all-null nutrients', () => {
    const d = normaliseOffProduct(preparedOnlyProduct);
    expect(Object.values(d.nutrients).every((v) => v === null)).toBe(true);
    expect(d.portions[0]).toEqual({ label: '1.5cup (42g)', grams: 42 });
  });

  it('derives kcal from kJ and sodium from salt when missing', () => {
    const d = normaliseOffProduct({
      code: '1',
      status: 1,
      product: {
        code: '1',
        product_name: 'Oat drink',
        nutriments: { 'energy-kj_100g': 209.2, salt_100g: 0.1 },
      },
    });
    expect(d.nutrients.kcal).toBe(50);
    expect(d.nutrients.sodium_mg).toBe(40);
  });

  it('nulls impossible values', () => {
    const d = normaliseOffProduct({
      code: '1',
      status: 1,
      product: {
        code: '1',
        product_name: 'Bad data',
        nutriments: { proteins_100g: 250, fat_100g: -1, 'energy-kcal_100g': 5000 },
      },
    });
    expect(d.nutrients.protein_g).toBeNull();
    expect(d.nutrients.fat_g).toBeNull();
    expect(d.nutrients.kcal).toBeNull();
  });

  it('throws OffNotFoundError for unknown products', () => {
    expect(() =>
      normaliseOffProduct({ code: '123', status: 0, status_verbose: 'product not found' }),
    ).toThrow(OffNotFoundError);
  });

  it('builds URLs and has a descriptive User-Agent without contact details', () => {
    const url = new URL(offSearchUrl('chicken breast', 10));
    expect(url.host).toBe('search.openfoodfacts.org');
    expect(url.searchParams.get('q')).toBe('chicken breast');
    expect(url.searchParams.get('page_size')).toBe('20');
    expect(offProductUrl('0038000200748')).toMatch(
      /^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/0038000200748\?fields=code,product_name,/,
    );
    expect(OFF_USER_AGENT).toBe('ActiveLife/0.1 (personal app)');
    expect(OFF_USER_AGENT).not.toMatch(/@/);
  });
});
