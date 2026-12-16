import {
  detailToCacheRow,
  readStoredNutrients,
  storedRowToDetail,
  storedRowToHit,
} from '../cache.ts';
import { ATTRIBUTION } from '../providers.ts';
import { emptyNutrients, type FoodDetail } from '../types.ts';

const detail: FoodDetail = {
  ref: 'afcd:F002594',
  name: 'Chicken, breast, lean flesh, raw',
  provider: 'afcd',
  nutrients: { ...emptyNutrients(), kcal: 98.47, iron_mg: 0.26 },
  portions: [{ label: '100 ml', grams: 103 }],
  attribution: ATTRIBUTION.afcd,
};

describe('foods_cache mapping', () => {
  it('round-trips a detail through a cache row', () => {
    const row = detailToCacheRow(detail);
    expect(row).toEqual({
      provider: 'afcd',
      provider_food_id: 'F002594',
      country: 'AU',
      name: detail.name,
      nutrients: detail.nutrients,
      portions: detail.portions,
    });
    expect(storedRowToDetail(row)).toEqual(detail);
    expect(storedRowToHit(row)).toEqual({
      ref: detail.ref,
      name: detail.name,
      provider: 'afcd',
      nutrients: detail.nutrients,
      portions: detail.portions,
    });
  });

  it('stores Open Food Facts rows without a country', () => {
    expect(detailToCacheRow({ ...detail, ref: 'off:123', provider: 'off' }).country).toBeNull();
  });

  it('rejects a ref that does not match the provider', () => {
    expect(() => detailToCacheRow({ ...detail, ref: 'usda:1' })).toThrow(/Bad food ref/);
  });

  it('reads untrusted jsonb: legacy keys, junk and missing portions', () => {
    expect(readStoredNutrients({ kcal: 389, protein: 16.9, iron_mg: 'x' })).toMatchObject({
      kcal: 389,
      protein_g: 16.9,
      iron_mg: null,
    });
    expect(readStoredNutrients(null)).toEqual(emptyNutrients());
    const d = storedRowToDetail({
      provider: 'usda',
      provider_food_id: '1',
      name: 'Oats',
      nutrients: {},
      portions: 'x',
    });
    expect(d.portions).toEqual([]);
    expect(() =>
      storedRowToDetail({ provider: 'x', provider_food_id: '1', name: 'X', nutrients: {} }),
    ).toThrow();
  });
});
