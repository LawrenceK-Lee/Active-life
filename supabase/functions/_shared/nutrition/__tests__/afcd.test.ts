// Fixtures: the header row plus three foods from the AFCD Release 3 "Nutrient profiles" and
// "Food details" workbooks (© FSANZ, CC BY 4.0), as read by read-excel-file.
import { afcdRecordsFromSheets, normaliseAfcd, normaliseAfcdHeader } from '../afcd.ts';
import { ATTRIBUTION } from '../providers.ts';
import profiles from './fixtures/afcd-profiles.json';
import details from './fixtures/afcd-details.json';

describe('AFCD normaliser', () => {
  const records = afcdRecordsFromSheets(profiles, details);
  const byKey = new Map(records.map((r) => [r.key, r]));

  it('normalises the multi-line headers', () => {
    expect(normaliseAfcdHeader('Energy with dietary fibre, equated \r\n(kJ)')).toBe(
      'Energy with dietary fibre, equated (kJ)',
    );
    expect(normaliseAfcdHeader('Malic acid\r\n (g)')).toBe('Malic acid (g)');
    expect(normaliseAfcdHeader(null)).toBe('');
  });

  it('finds the header row and builds one record per food', () => {
    expect(records.map((r) => r.key)).toEqual(['F002258', 'F005634', 'F002594']);
    expect(byKey.get('F002594')!.name).toBe('Chicken, breast, lean flesh, raw');
  });

  it('derives kcal from kJ (AFCD gives energy in kJ only) and reads iron', () => {
    const d = normaliseAfcd(byKey.get('F002594')!);
    expect(d.ref).toBe('afcd:F002594');
    expect(d.provider).toBe('afcd');
    expect(d.attribution).toBe(ATTRIBUTION.afcd);
    expect(d.nutrients.kcal).toBe(98.47); // 412 kJ / 4.184
    expect(d.nutrients).toMatchObject({ iron_mg: 0.26, sat_fat_g: 0.25 });
    expect(d.nutrients.protein_g).toBeGreaterThan(20);
  });

  it('keeps blank cells null', () => {
    // Release 3 fills the core nutrients for these foods, so blank two cells in a copy.
    const chicken = byKey.get('F002594')!;
    const d = normaliseAfcd({
      ...chicken,
      values: { ...chicken.values, 'Vitamin C (mg)': null, 'Iron (Fe) (mg)': undefined },
    });
    expect(d.nutrients.vitamin_c_mg).toBeNull();
    expect(d.nutrients.iron_mg).toBeNull();
    expect(d.nutrients.kcal).toBe(98.47);
  });

  it('adds a 100 ml portion from the specific gravity of liquids only', () => {
    expect(normaliseAfcd(byKey.get('F005634')!).portions).toEqual([
      { label: '100 ml', grams: 103 },
    ]);
    expect(normaliseAfcd(byKey.get('F002594')!).portions).toEqual([]); // solid: gravity 0
  });

  it('works without the details workbook', () => {
    const plain = afcdRecordsFromSheets(profiles);
    expect(plain.every((r) => r.specificGravity === null)).toBe(true);
  });

  it('fails loudly without a header row', () => {
    expect(() => afcdRecordsFromSheets([['nope']])).toThrow(/Public Food Key/);
  });
});
