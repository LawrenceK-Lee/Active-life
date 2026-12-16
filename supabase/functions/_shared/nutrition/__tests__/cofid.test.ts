// Fixture: the header rows plus three foods from each used sheet of CoFID 2021
// (Public Health England, Open Government Licence v3.0), as read by read-excel-file.
import {
  cofidRecordsFromSheets,
  normaliseCofid,
  parseCofidValue,
  type CofidSheet,
} from '../cofid.ts';
import { ATTRIBUTION } from '../providers.ts';
import sheetsFixture from './fixtures/cofid-sheets.json';

const sheets = sheetsFixture as CofidSheet[];

describe('CoFID values', () => {
  it('parses trace, not-determined and bracketed values', () => {
    expect(parseCofidValue('Tr')).toBe(0);
    expect(parseCofidValue('N')).toBeNull();
    expect(parseCofidValue('')).toBeNull();
    expect(parseCofidValue(null)).toBeNull();
    expect(parseCofidValue('(1.2)')).toBe(1.2);
    expect(parseCofidValue('0.70')).toBe(0.7);
    expect(parseCofidValue(1.1)).toBe(1.1);
  });
});

describe('CoFID normaliser', () => {
  const records = cofidRecordsFromSheets(sheets);
  const byCode = new Map(records.map((r) => [r.code, r]));

  it('merges the proximates, inorganics and vitamins sheets by food code', () => {
    expect(records.map((r) => r.code).sort()).toEqual(['13-145', '17-222', '18-323']);
    const chicken = byCode.get('18-323')!;
    expect(chicken.name).toBe('Chicken, breast, grilled without skin, meat only');
    expect(chicken.values).toHaveProperty('KCALS');
    expect(chicken.values).toHaveProperty('FE');
    expect(chicken.values).toHaveProperty('VITC');
  });

  it('reads per-100 g nutrients including iron', () => {
    const d = normaliseCofid(byCode.get('18-323')!);
    expect(d.ref).toBe('cofid:18-323');
    expect(d.provider).toBe('cofid');
    expect(d.attribution).toBe(ATTRIBUTION.cofid);
    expect(d.nutrients).toMatchObject({
      kcal: 148,
      protein_g: 32,
      fat_g: 2.2,
      iron_mg: 0.4,
      sodium_mg: 55,
    });
    expect(d.portions).toEqual([]);
  });

  it('maps "Tr" to 0 and "N" to null', () => {
    const ackee = normaliseCofid(byCode.get('13-145')!); // SATFOD "N", AOAC fibre blank, NSP "N"
    expect(ackee.nutrients).toMatchObject({ kcal: 151, iron_mg: 0.7, vitamin_c_mg: 30 });
    expect(ackee.nutrients.sat_fat_g).toBeNull();
    expect(ackee.nutrients.fibre_g).toBeNull();
    const cider = normaliseCofid(byCode.get('17-222')!); // PROT "Tr"
    expect(byCode.get('17-222')!.values.PROT).toBe('Tr');
    expect(cider.nutrients.protein_g).toBe(0);
  });

  it('converts alcoholic drinks from per 100 ml to per 100 g using the specific gravity', () => {
    const cider = byCode.get('17-222')!;
    expect(cider.specificGravity).toBe(1.01);
    const d = normaliseCofid(cider);
    const per100ml = parseCofidValue(cider.values.KCALS)!;
    expect(d.nutrients.kcal).toBeCloseTo(per100ml / 1.01, 3);
    expect(d.portions).toEqual([{ label: '100 ml', grams: 101 }]);
  });

  it('derives kcal from kJ when only kJ is given', () => {
    // Modified copy: CoFID 2021 always lists both, so blank the kcal cell.
    const rec = byCode.get('18-323')!;
    const d = normaliseCofid({ ...rec, values: { ...rec.values, KCALS: null, KJ: '627' } });
    expect(d.nutrients.kcal).toBe(149.857);
  });

  it('keeps two foods that share a code apart (CoFID reuses 13-669)', () => {
    const dup = sheets.map((sheet) => ({
      ...sheet,
      rows: [
        ...sheet.rows,
        ...sheet.rows
          .filter((r) => r[0] === '18-323')
          .map((r) => ['13-145', 'Watercress, raw', ...r.slice(2)]),
      ],
    }));
    const recs = cofidRecordsFromSheets(dup);
    expect(recs.map((r) => r.code).sort()).toEqual(['13-145', '13-145_2', '17-222', '18-323']);
    const ackee = recs.find((r) => r.code === '13-145')!;
    const second = recs.find((r) => r.code === '13-145_2')!;
    expect(ackee.name).toBe('Ackee, canned, drained');
    expect(normaliseCofid(ackee).nutrients.kcal).toBe(151);
    expect(second.name).toBe('Watercress, raw');
    expect(normaliseCofid(second).nutrients.kcal).toBe(148);
  });

  it('fails loudly when a sheet is missing', () => {
    expect(() => cofidRecordsFromSheets(sheets.slice(0, 2))).toThrow(/1.4 Inorganics/);
  });
});
