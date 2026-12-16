import { bmrMifflinStJeor, dailyTargets, type TargetsInput } from './targets';

const base: TargetsInput = {
  sex: 'female',
  birthYear: 1996, // 30 in 2026
  heightCm: 165,
  weightKg: 60,
  activityLevel: 'moderate',
  goal: 'maintain',
  today: '2026-12-16',
  trainingIntensity: 'none',
  cycleEnabled: false,
  phase: null,
};

describe('dailyTargets', () => {
  it('female, 30 y, 165 cm, 60 kg, moderate, maintain → ~2,050 kcal', () => {
    const t = dailyTargets(base);
    expect(bmrMifflinStJeor('female', 60, 165, 30)).toBeCloseTo(1320.25);
    expect(t.kcal).toBe(2050);
    expect(t.kcal).toBeGreaterThanOrEqual(2000);
    expect(t.kcal).toBeLessThanOrEqual(2200);
    expect(t.protein_g).toBe(72); // 1.2 g/kg on a rest day
    expect(t.fat_g).toBe(68); // 30% of kcal
    expect(t.carbs_g).toBe(288); // the remainder
    expect(t.protein_g * 4 + t.fat_g * 9 + t.carbs_g * 4).toBeCloseTo(t.kcal, -1);
    expect(t.fibre_g).toBe(25);
    expect(t.iron_mg).toBe(8);
    expect(t.estimated).toBe(false);
  });

  it('rounds kcal to 10 and grams to integers', () => {
    const t = dailyTargets({ ...base, weightKg: 61.3, heightCm: 167.2 });
    expect(t.kcal % 10).toBe(0);
    for (const v of [t.protein_g, t.carbs_g, t.fat_g, t.fibre_g, t.iron_mg]) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('uses the midpoint constant (−78) when sex is null', () => {
    const none = dailyTargets({ ...base, sex: null });
    const male = dailyTargets({ ...base, sex: 'male' });
    const female = dailyTargets(base);
    expect(none.kcal).toBe(2180); // (1320.25 + 83) × 1.55 = 2175
    expect(none.kcal).toBeGreaterThan(female.kcal);
    expect(none.kcal).toBeLessThan(male.kcal);
    expect(male.kcal).toBe(2300);
    expect(male.fibre_g).toBe(30);
    expect(none.fibre_g).toBe(25);
  });

  it('falls back to 2000 kcal / 90 g protein when body metrics are missing', () => {
    for (const missing of [{ weightKg: null }, { heightCm: null }, { birthYear: null }]) {
      const t = dailyTargets({ ...base, ...missing });
      expect(t).toMatchObject({ kcal: 2000, protein_g: 90, estimated: true });
    }
    expect(dailyTargets({ ...base, weightKg: null, goal: 'lose' }).kcal).toBe(1700);
    expect(dailyTargets({ ...base, weightKg: null, goal: 'gain' }).kcal).toBe(2200);
  });

  it('marks the result estimated when activity level is missing (light assumed)', () => {
    const t = dailyTargets({ ...base, activityLevel: null });
    expect(t.estimated).toBe(true);
    expect(t.kcal).toBe(Math.round((1320.25 * 1.375) / 10) * 10);
  });

  it('applies the goal: lose −15%, gain +10%', () => {
    expect(dailyTargets({ ...base, goal: 'lose' }).kcal).toBe(1740);
    expect(dailyTargets({ ...base, goal: 'gain' }).kcal).toBe(2250);
    expect(dailyTargets({ ...base, goal: null }).kcal).toBe(2050);
  });

  it('adds training kcal and raises protein to 1.6 g/kg on training days', () => {
    expect(dailyTargets({ ...base, trainingIntensity: 'light' }).kcal).toBe(2150);
    expect(dailyTargets({ ...base, trainingIntensity: 'moderate' }).kcal).toBe(2200);
    const hard = dailyTargets({ ...base, trainingIntensity: 'hard' });
    expect(hard.kcal).toBe(2250);
    expect(hard.protein_g).toBe(96);
  });

  it('enforces a 50 g protein minimum', () => {
    expect(dailyTargets({ ...base, weightKg: 35 }).protein_g).toBe(50);
  });

  it('adds 100 kcal in the luteal phase only when cycle tracking is on', () => {
    expect(dailyTargets({ ...base, cycleEnabled: true, phase: 'luteal' }).kcal).toBe(2150);
    expect(dailyTargets({ ...base, cycleEnabled: false, phase: 'luteal' }).kcal).toBe(2050);
    expect(dailyTargets({ ...base, cycleEnabled: true, phase: 'follicular' }).kcal).toBe(2050);
  });

  it('sets iron to 18 mg with cycle tracking on, 8 mg off', () => {
    expect(dailyTargets({ ...base, cycleEnabled: true }).iron_mg).toBe(18);
    expect(dailyTargets({ ...base, cycleEnabled: false }).iron_mg).toBe(8);
  });
});
