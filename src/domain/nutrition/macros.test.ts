import {
  attributionLine,
  emptyNutrients,
  formatKcal,
  formatMacroG,
  formatMg,
  formatQty,
  ingredientNutrients,
  parseNutrients,
  parseServingNutrients,
  perServing,
  providerOfRef,
  recipeTotals,
  scaleQty,
} from './macros';
import type { Nutrients } from './types';

function n(partial: Partial<Nutrients>): Nutrients {
  return { ...emptyNutrients(), ...partial };
}

const beef = n({ kcal: 107.5, protein_g: 22, fat_g: 2, carbs_g: 0, iron_mg: 2.1 });
const broccoli = n({ kcal: 32, protein_g: 4, fat_g: 0.4, carbs_g: 2, iron_mg: 0.72 });

describe('ingredientNutrients', () => {
  it('scales per-100 g values to grams', () => {
    const r = ingredientNutrients(beef, 300);
    expect(r.kcal).toBeCloseTo(322.5);
    expect(r.iron_mg).toBeCloseTo(6.3);
  });

  it('keeps unknown nutrients null', () => {
    expect(ingredientNutrients(beef, 300).fibre_g).toBeNull();
    expect(ingredientNutrients(null, 300).kcal).toBeNull();
    expect(ingredientNutrients(beef, Number.NaN).kcal).toBeNull();
  });
});

describe('recipeTotals', () => {
  it('sums ingredients with full coverage', () => {
    const r = recipeTotals([
      { grams: 300, per100g: beef },
      { grams: 200, per100g: broccoli },
    ]);
    expect(r.totals.kcal).toBeCloseTo(322.5 + 64);
    expect(r.totals.iron_mg).toBeCloseTo(6.3 + 1.44);
    expect(r.coverage).toBe(1);
    expect(r.totalGrams).toBe(500);
    expect(r.unweighed).toBe(0);
  });

  it('leaves a nutrient null unless some ingredient has it', () => {
    const r = recipeTotals([
      { grams: 300, per100g: beef },
      { grams: 100, per100g: n({ kcal: 50, fibre_g: 3 }) },
    ]);
    expect(r.totals.fibre_g).toBeCloseTo(3);
    expect(r.totals.sodium_mg).toBeNull();
    // Beef has no fibre value: it is unknown, not zero, but the sum uses what is known.
    expect(r.totals.protein_g).toBeCloseTo(66);
  });

  it('tracks coverage by grams for unlinked ingredients', () => {
    const r = recipeTotals([
      { grams: 300, per100g: beef },
      { grams: 100, per100g: null },
    ]);
    expect(r.coverage).toBeCloseTo(0.75);
    expect(r.totals.kcal).toBeCloseTo(322.5);
  });

  it('does not count an ingredient without kcal as covered', () => {
    const r = recipeTotals([
      { grams: 100, per100g: n({ iron_mg: 1 }) },
      { grams: 100, per100g: beef },
    ]);
    expect(r.coverage).toBeCloseTo(0.5);
    expect(r.totals.iron_mg).toBeCloseTo(3.1);
  });

  it('skips unweighed ingredients', () => {
    const r = recipeTotals([
      { grams: null, per100g: beef },
      { grams: 200, per100g: broccoli },
    ]);
    expect(r.unweighed).toBe(1);
    expect(r.totals.kcal).toBeCloseTo(64);
    expect(r.coverage).toBe(1);
  });

  it('is all-null with zero coverage for no data', () => {
    const r = recipeTotals([]);
    expect(r.totals.kcal).toBeNull();
    expect(r.coverage).toBe(0);
    expect(recipeTotals([{ grams: 50, per100g: null }]).totals.kcal).toBeNull();
  });
});

describe('perServing / scaleQty', () => {
  it('divides totals by servings', () => {
    const s = perServing(n({ kcal: 500, iron_mg: 8 }), 2);
    expect(s.kcal).toBe(250);
    expect(s.iron_mg).toBe(4);
    expect(s.fat_g).toBeNull();
  });

  it('returns nulls for invalid servings', () => {
    expect(perServing(n({ kcal: 500 }), 0).kcal).toBeNull();
    expect(perServing(n({ kcal: 500 }), -1).kcal).toBeNull();
  });

  it('scales quantities to the chosen servings', () => {
    expect(scaleQty(300, 2, 4)).toBe(600);
    expect(scaleQty(1, 2, 3)).toBe(1.5);
    expect(scaleQty(null, 2, 4)).toBeNull();
    expect(scaleQty(300, 0, 4)).toBe(300);
  });
});

describe('parsing stored JSON', () => {
  it('parses nutrients and drops invalid values', () => {
    const p = parseNutrients({ kcal: 100, protein_g: '5', fat_g: -1, iron_mg: 2 });
    expect(p?.kcal).toBe(100);
    expect(p?.protein_g).toBeNull();
    expect(p?.fat_g).toBeNull();
    expect(p?.iron_mg).toBe(2);
    expect(parseNutrients(null)).toBeNull();
    expect(parseNutrients([1])).toBeNull();
  });

  it('parses serving nutrients with coverage and sources', () => {
    const s = parseServingNutrients({ kcal: 250, coverage: 0.8, sources: ['afcd', 'bogus'] });
    expect(s?.coverage).toBe(0.8);
    expect(s?.sources).toEqual(['afcd']);
    expect(parseServingNutrients({ kcal: 1 })?.coverage).toBe(1);
  });

  it('reads the provider of a food ref', () => {
    expect(providerOfRef('afcd:F000739')).toBe('afcd');
    expect(providerOfRef('nope:1')).toBeNull();
    expect(providerOfRef(null)).toBeNull();
  });
});

describe('display helpers', () => {
  it('formats values', () => {
    expect(formatKcal(259.4)).toBe('259');
    expect(formatKcal(null)).toBe('–');
    expect(formatMacroG(4.46)).toBe('4.5');
    expect(formatMacroG(42.4)).toBe('42');
    expect(formatMg(3.96)).toBe('4');
    expect(formatMg(6.14)).toBe('6.1');
    expect(formatQty(1.5)).toBe('1.5');
    expect(formatQty(1 / 3)).toBe('0.33');
    expect(formatQty(600.4)).toBe('600');
    expect(formatQty(null)).toBe('');
  });

  it('builds the attribution line', () => {
    expect(attributionLine(['afcd'], false)).toBe('Per serving · AFCD (Australia)');
    expect(attributionLine([], true)).toBe('Per serving · entered manually');
    expect(attributionLine([], false)).toBe('Per serving');
  });
});
