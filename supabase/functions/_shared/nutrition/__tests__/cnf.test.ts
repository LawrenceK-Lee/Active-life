// Fixture: rows for two foods cut from the Canadian Nutrient File 2026 CSVs
// (Health Canada, Open Government Licence – Canada), kept as raw CSV text.
import { normaliseCnfTables } from '../cnf.ts';
import { iterateCsv, parseCsvRecords } from '../csv.ts';
import { ATTRIBUTION } from '../providers.ts';
import csv from './fixtures/cnf-csv.json';

function tables(nutrientAmount = csv.nutrientAmount) {
  return {
    foods: parseCsvRecords(csv.foodName),
    nutrientAmounts: parseCsvRecords(nutrientAmount),
    measureWeights: parseCsvRecords(csv.measureWeight),
    measureNames: parseCsvRecords(csv.measureName),
  };
}

describe('CSV reader', () => {
  it('handles quotes, escaped quotes, CRLF, BOM and blank lines', () => {
    const text = '﻿a,b,c\r\n1,"x, y","say ""hi"""\r\n\r\n2,,"multi\nline"\n';
    expect(Array.from(iterateCsv(text))).toEqual([
      ['a', 'b', 'c'],
      ['1', 'x, y', 'say "hi"'],
      ['2', '', 'multi\nline'],
    ]);
    expect(parseCsvRecords(text)[0]).toEqual({ a: '1', b: 'x, y', c: 'say "hi"' });
  });

  it('parses the real CNF food names (quoted, with commas)', () => {
    const foods = parseCsvRecords(csv.foodName);
    expect(foods.map((f) => f.Food_Description_EN)).toEqual([
      'Cheese souffle',
      'Chicken, broiler, breast, skinless, boneless, meat, raw',
    ]);
  });
});

describe('CNF normaliser', () => {
  const foods = normaliseCnfTables(tables());
  const chicken = foods.find((f) => f.ref === 'cnf:841')!;
  const souffle = foods.find((f) => f.ref === 'cnf:2')!;

  it('joins the tables into one food per code', () => {
    expect(foods.map((f) => f.ref)).toEqual(['cnf:2', 'cnf:841']);
    expect(chicken.provider).toBe('cnf');
    expect(chicken.attribution).toBe(ATTRIBUTION.cnf);
  });

  it('reads per-100 g nutrients including iron', () => {
    expect(chicken.nutrients).toEqual({
      kcal: 120,
      protein_g: 22.5,
      carbs_g: 0,
      fat_g: 2.62,
      fibre_g: 0,
      sugar_g: 0,
      sat_fat_g: 0.563,
      sodium_mg: 45,
      iron_mg: 0.37,
      calcium_mg: 5,
      magnesium_mg: 28,
      vitamin_c_mg: 0,
    });
    expect(souffle.nutrients.iron_mg).toBe(0.743);
  });

  it('uses user-defined measures (type 6) as portions in grams, not refuse (type 3)', () => {
    expect(chicken.portions).toEqual([
      { label: '1 breast', grams: 272 },
      { label: '125 g', grams: 125 },
      { label: '1 food guide serving = 90g', grams: 90 },
    ]);
    expect(souffle.portions).toContainEqual({ label: '250 ml', grams: 100.38 });
    expect(foods.some((f) => f.portions.some((p) => /refuse/.test(p.label)))).toBe(false);
  });

  it('derives kcal from kJ when kcal (208) is missing, and leaves absent nutrients null', () => {
    // Modified copy: drop the chicken's kcal and vitamin C rows.
    const without = csv.nutrientAmount
      .split('\n')
      .filter((l) => !/^841,(208|401),/.test(l))
      .join('\n');
    const modified = normaliseCnfTables(tables(without)).find((f) => f.ref === 'cnf:841')!;
    expect(modified.nutrients.kcal).toBe(119.742); // 501 kJ / 4.184
    expect(modified.nutrients.vitamin_c_mg).toBeNull();
  });
});
