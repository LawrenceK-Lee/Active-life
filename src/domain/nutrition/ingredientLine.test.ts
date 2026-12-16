import { ingredientSearchQuery, parseIngredientLine } from './ingredientLine';

describe('parseIngredientLine', () => {
  it.each([
    ['2 cups plain flour, sifted', { qty: 2, unit: 'cup', name: 'plain flour', note: 'sifted' }],
    ['1 ½ cups (190 g) plain flour', { qty: 190, unit: 'g', name: 'plain flour', note: '' }],
    ['1½ tbsp olive oil', { qty: 1.5, unit: 'tbsp', name: 'olive oil', note: '' }],
    ['1 1/2 tsp salt', { qty: 1.5, unit: 'tsp', name: 'salt', note: '' }],
    ['½ cup milk', { qty: 0.5, unit: 'cup', name: 'milk', note: '' }],
    ['500g beef mince', { qty: 500, unit: 'g', name: 'beef mince', note: '' }],
    [
      '1 kg potatoes, peeled and cubed',
      { qty: 1, unit: 'kg', name: 'potatoes', note: 'peeled and cubed' },
    ],
    ['250 ml chicken stock', { qty: 250, unit: 'ml', name: 'chicken stock', note: '' }],
    ['8 oz cream cheese, softened', { qty: 8, unit: 'oz', name: 'cream cheese', note: 'softened' }],
    ['1 lb ground turkey', { qty: 1, unit: 'lb', name: 'ground turkey', note: '' }],
    ['2 large eggs', { qty: 2, unit: 'piece', name: 'eggs', note: '' }],
    ['3 cloves garlic, minced', { qty: 3, unit: 'piece', name: 'garlic', note: 'minced' }],
    ['1 onion, finely chopped', { qty: 1, unit: 'piece', name: 'onion', note: 'finely chopped' }],
    [
      '1 (14 oz) can diced tomatoes',
      { qty: 1, unit: 'piece', name: 'tomatoes', note: 'diced, 14 oz' },
    ],
    ['2-3 carrots', { qty: 2.5, unit: 'piece', name: 'carrots', note: '' }],
    ['2 to 4 tbsp honey', { qty: 3, unit: 'tbsp', name: 'honey', note: '' }],
    ['1 T butter', { qty: 1, unit: 'tbsp', name: 'butter', note: '' }],
    ['1 t vanilla', { qty: 1, unit: 'tsp', name: 'vanilla', note: '' }],
    [
      'Salt and pepper, to taste',
      { qty: null, unit: 'g', name: 'Salt and pepper', note: 'to taste' },
    ],
    ['• 200 g Greek yoghurt', { qty: 200, unit: 'g', name: 'Greek yoghurt', note: '' }],
    ['1 cup of rice', { qty: 1, unit: 'cup', name: 'rice', note: '' }],
  ])('%s', (line, expected) => {
    expect(parseIngredientLine(line)).toEqual(expected);
  });

  it('never returns an empty name', () => {
    expect(parseIngredientLine('2 cups').name).toBe('2 cups');
  });
});

describe('ingredientSearchQuery', () => {
  it('drops size and quality words and punctuation, keeps at most six words', () => {
    expect(ingredientSearchQuery('extra virgin olive oil')).toBe('olive oil');
    expect(ingredientSearchQuery('large free-range eggs!')).toBe('free-range eggs');
    expect(ingredientSearchQuery('a b c d e f g h')).toBe('a b c d e f');
  });
});
