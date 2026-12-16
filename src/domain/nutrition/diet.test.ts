import { dietStyle, recipeFitsDiet } from './diet';

describe('recipeFitsDiet', () => {
  it('accepts anything with no flags', () => {
    expect(recipeFitsDiet([], [])).toBe(true);
    expect(recipeFitsDiet(['dinner'], [])).toBe(true);
  });

  it('vegan requires the vegan tag', () => {
    expect(recipeFitsDiet(['vegan'], ['vegan'])).toBe(true);
    expect(recipeFitsDiet(['vegetarian'], ['vegan'])).toBe(false);
    expect(recipeFitsDiet([], ['vegan'])).toBe(false);
  });

  it('vegetarian accepts vegetarian or vegan', () => {
    expect(recipeFitsDiet(['vegetarian'], ['vegetarian'])).toBe(true);
    expect(recipeFitsDiet(['vegan'], ['vegetarian'])).toBe(true);
    expect(recipeFitsDiet(['pescatarian'], ['vegetarian'])).toBe(false);
  });

  it('pescatarian accepts pescatarian, vegetarian or vegan', () => {
    expect(recipeFitsDiet(['pescatarian'], ['pescatarian'])).toBe(true);
    expect(recipeFitsDiet(['vegetarian'], ['pescatarian'])).toBe(true);
    expect(recipeFitsDiet(['vegan'], ['pescatarian'])).toBe(true);
    expect(recipeFitsDiet(['high-protein'], ['pescatarian'])).toBe(false);
  });

  it.each([
    ['gluten_free', 'gluten-free'],
    ['dairy_free', 'dairy-free'],
    ['nut_free', 'nut-free'],
    ['halal', 'halal'],
  ])('%s requires the %s tag', (flag, tag) => {
    expect(recipeFitsDiet([tag], [flag])).toBe(true);
    expect(recipeFitsDiet(['vegan'], [flag])).toBe(false);
  });

  it('requires every flag and compares case-insensitively', () => {
    expect(recipeFitsDiet(['Vegan', 'Gluten-Free'], ['vegan', 'gluten_free'])).toBe(true);
    expect(recipeFitsDiet(['vegan'], ['vegan', 'gluten_free'])).toBe(false);
  });

  it('ignores unknown flags', () => {
    expect(recipeFitsDiet([], ['keto'])).toBe(true);
  });
});

describe('dietStyle', () => {
  it('picks the strictest style', () => {
    expect(dietStyle([])).toBe('omnivore');
    expect(dietStyle(['halal'])).toBe('omnivore');
    expect(dietStyle(['pescatarian'])).toBe('pescatarian');
    expect(dietStyle(['pescatarian', 'vegetarian'])).toBe('vegetarian');
    expect(dietStyle(['vegetarian', 'vegan'])).toBe('vegan');
  });
});
