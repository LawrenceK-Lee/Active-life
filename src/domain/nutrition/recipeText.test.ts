import { parseDurationText, parseNutritionText, recipeFromText } from './recipeText';

// Shaped like on-device OCR of a cookbook page: wrapped lines, a page number, headings.
const PAGE = `Lemon Chicken Traybake
Serves 4 · Prep 15 min · Cook 45 mins
INGREDIENTS
8 chicken thighs, skin on
2 lemons, cut into wedges
500 g baby potatoes, halved
3 tbsp olive oil
1 cup chicken stock,
or water
salt and pepper
METHOD
1. Heat the oven to 200°C. Put the chicken and
potatoes in a large roasting tin.
2. Squeeze over the lemons and drizzle with the oil.
3. Roast for 45 minutes until golden.
Nutrition per serving
Calories 520 | Protein 38g | Carbs 30g | Fat 26g | Saturated fat 7g
84`;

describe('recipeFromText', () => {
  it('reads a page with headings, wrapped lines, meta line and nutrition strip', () => {
    expect(recipeFromText(PAGE)).toEqual({
      title: 'Lemon Chicken Traybake',
      servings: 4,
      prepMin: 15,
      cookMin: 45,
      ingredients: [
        '8 chicken thighs, skin on',
        '2 lemons, cut into wedges',
        '500 g baby potatoes, halved',
        '3 tbsp olive oil',
        '1 cup chicken stock, or water',
        'salt and pepper',
      ],
      instructions: [
        'Heat the oven to 200°C. Put the chicken and potatoes in a large roasting tin.',
        'Squeeze over the lemons and drizzle with the oil.',
        'Roast for 45 minutes until golden.',
      ],
      imageUrl: null,
      sourceUrl: null,
      nutrition: { kcal: 520, protein_g: 38, carbs_g: 30, fat_g: 26 },
      source: 'text',
    });
  });

  it('reads a card without headings: amounts are ingredients, sentences are steps', () => {
    const card = `Banana Oat Pancakes
2 ripe bananas
1 cup rolled oats
2 eggs
pinch of cinnamon
Blend everything until smooth. Heat a non-stick pan over
medium heat.
Cook spoonfuls for 2 minutes each side.`;
    const r = recipeFromText(card);
    expect(r?.title).toBe('Banana Oat Pancakes');
    expect(r?.ingredients).toEqual([
      '2 ripe bananas',
      '1 cup rolled oats',
      '2 eggs',
      'pinch of cinnamon',
    ]);
    expect(r?.instructions).toEqual([
      'Blend everything until smooth. Heat a non-stick pan over medium heat.',
      'Cook spoonfuls for 2 minutes each side.',
    ]);
    // "Cook ... 2 minutes" in a step is not the cooking time.
    expect(r?.cookMin).toBeNull();
    expect(r?.servings).toBeNull();
    expect(r?.nutrition).toBeNull();
  });

  it('drops sub-headings and bullets, keeps unicode fractions, skips notes', () => {
    const text = `Ingredients
For the dressing:
• ½ cup yoghurt
• 1 tsp honey
Method
Whisk together.
Notes
Keeps for 3 days.`;
    const r = recipeFromText(text);
    expect(r?.title).toBe('Imported recipe');
    expect(r?.ingredients).toEqual(['½ cup yoghurt', '1 tsp honey']);
    expect(r?.instructions).toEqual(['Whisk together.']);
  });

  it('does not treat an ingredient amount as nutrition', () => {
    const r = recipeFromText(
      `Shake\nIngredients\n2 tbsp protein powder\n250 ml milk\nMethod\nShake.`,
    );
    expect(r?.ingredients).toEqual(['2 tbsp protein powder', '250 ml milk']);
    expect(r?.nutrition).toBeNull();
  });

  it('returns null when nothing looks like a recipe', () => {
    expect(recipeFromText('')).toBeNull();
    expect(recipeFromText('Chapter Three\nA short history of bread.')).toBeNull();
  });
});

describe('helpers', () => {
  it.each([
    ['45 minutes', 45],
    ['1 hr 15 mins', 75],
    ['1.5 hours', 90],
    ['1h 30m', 90],
    ['soon', null],
  ])('parseDurationText(%p) = %p', (s, expected) => {
    expect(parseDurationText(s)).toBe(expected);
  });

  it('reads nutrition in either order and converts kJ', () => {
    expect(parseNutritionText(['350 kcal', 'Iron 2.5 mg'])).toEqual({ kcal: 350, iron_mg: 2.5 });
    expect(parseNutritionText(['Energy 1046 kJ'])).toEqual({ kcal: 250 });
    expect(parseNutritionText(['Saturated fat 4g'])).toBeNull();
  });
});
