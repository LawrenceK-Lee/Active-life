import {
  cleanText,
  extractJsonLd,
  findRecipeNode,
  htmlToText,
  ogImage,
  parseInstructions,
  parseIsoDuration,
  parseNutrientAmount,
  parseNutrition,
  parseYield,
  recipeFromHtml,
} from '../jsonld.ts';

// Shaped like a WordPress recipe-plugin page: an @graph with WebPage, Person and Recipe nodes.
const GRAPH_PAGE = `<!doctype html><html><head>
<meta property="og:image" content="https://cdn.example.com/og.jpg">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Site"}</script>
<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
  {"@type":"WebPage","@id":"https://example.com/stew/"},
  {"@type":["Recipe","NewsArticle"],
   "name":"Beef &amp; Barley Stew",
   "image":[{"@type":"ImageObject","url":"/img/stew.jpg"}],
   "recipeYield":["4","4 servings"],
   "prepTime":"PT15M","cookTime":"PT1H30M",
   "recipeIngredient":["500 g beef chuck, cubed","1 cup pearl barley","2 carrots, diced"],
   "recipeInstructions":[
     {"@type":"HowToSection","name":"Stew","itemListElement":[
       {"@type":"HowToStep","text":"Brown the beef."},
       {"@type":"HowToStep","text":"Add barley &amp; stock; simmer 90 min."}]},
     {"@type":"HowToStep","text":"Serve hot."}],
   "nutrition":{"@type":"NutritionInformation","calories":"520 kcal","proteinContent":"38 g",
     "carbohydrateContent":"45g","fatContent":"18.5 g","ironContent":"4.2 mg"}}
]}
</script></head><body><p>Hello</p></body></html>`;

describe('recipeFromHtml', () => {
  it('reads a Recipe node from an @graph with sections, relative images and nutrition', () => {
    const r = recipeFromHtml(GRAPH_PAGE, 'https://example.com/stew/');
    expect(r).toEqual({
      title: 'Beef & Barley Stew',
      servings: 4,
      prepMin: 15,
      cookMin: 90,
      ingredients: ['500 g beef chuck, cubed', '1 cup pearl barley', '2 carrots, diced'],
      instructions: [
        'Stew:',
        'Brown the beef.',
        'Add barley & stock; simmer 90 min.',
        'Serve hot.',
      ],
      imageUrl: 'https://example.com/img/stew.jpg',
      sourceUrl: 'https://example.com/stew/',
      nutrition: { kcal: 520, protein_g: 38, carbs_g: 45, fat_g: 18.5, iron_mg: 4.2 },
      source: 'structured',
    });
  });

  it('returns null when the page has no recipe or the recipe has no ingredients', () => {
    expect(recipeFromHtml('<html><body>No data</body></html>', null)).toBeNull();
    const empty = `<script type="application/ld+json">{"@type":"Recipe","name":"X","recipeIngredient":[]}</script>`;
    expect(recipeFromHtml(empty, null)).toBeNull();
  });

  it('falls back to totalTime and the legacy `ingredients` field; nutrition null when absent', () => {
    const html = `<script type='application/ld+json'>
      {"@type":"Recipe","name":"Toast","ingredients":["2 slices bread"],"totalTime":"PT5M",
       "recipeInstructions":"Toast the bread.\\nButter it."}</script>`;
    const r = recipeFromHtml(html, null);
    expect(r?.prepMin).toBeNull();
    expect(r?.cookMin).toBe(5);
    expect(r?.instructions).toEqual(['Toast the bread.', 'Butter it.']);
    expect(r?.nutrition).toBeNull();
    expect(r?.servings).toBeNull();
  });
});

describe('extractJsonLd / findRecipeNode', () => {
  it('skips blocks that are not JSON and tolerates raw newlines inside strings', () => {
    const html =
      '<script type="application/ld+json">not json</script>' +
      '<script type="application/ld+json">{"@type":"Recipe","name":"A\nB"}</script>';
    const blocks = extractJsonLd(html);
    expect(blocks).toHaveLength(1);
    expect(findRecipeNode(blocks[0])?.name).toBe('A B');
  });

  it('finds a recipe inside mainEntity and arrays', () => {
    const json = [{ '@type': 'WebPage', mainEntity: { '@type': 'Recipe', name: 'Deep' } }];
    expect(findRecipeNode(json)?.name).toBe('Deep');
    expect(findRecipeNode({ '@type': 'WebPage' })).toBeNull();
  });
});

describe('field parsers', () => {
  it.each([
    ['PT20M', 20],
    ['PT1H', 60],
    ['P0DT1H15M', 75],
    ['PT90S', 2],
    ['PT0M', null],
    ['20 minutes', null],
    ['P', null],
    [undefined, null],
  ])('parseIsoDuration(%p) = %p', (value, expected) => {
    expect(parseIsoDuration(value)).toBe(expected);
  });

  it.each([
    [4, 4],
    ['6', 6],
    ['Serves 4-6', 4],
    ['Makes 12 muffins', 12],
    [['8', '8 slices'], 8],
    ['some', null],
    [0, null],
  ])('parseYield(%p) = %p', (value, expected) => {
    expect(parseYield(value)).toBe(expected);
  });

  it('converts nutrient units', () => {
    expect(parseNutrientAmount('1046 kJ', 'kcal')).toBe(250);
    expect(parseNutrientAmount('1,200 calories', 'kcal')).toBe(1200);
    expect(parseNutrientAmount('12,5 g', 'g')).toBe(12.5);
    expect(parseNutrientAmount('500 mg', 'g')).toBe(0.5);
    expect(parseNutrientAmount('0.004 g', 'mg')).toBe(4);
    expect(parseNutrientAmount('900 mcg', 'mg')).toBeCloseTo(0.9);
    expect(parseNutrientAmount('n/a', 'g')).toBeNull();
    expect(parseNutrition({ calories: '300' })).toEqual({ kcal: 300 });
    expect(parseNutrition({})).toBeNull();
  });

  it('flattens instruction shapes', () => {
    expect(parseInstructions(['<p>One</p>', { text: 'Two' }, { name: 'Three' }])).toEqual([
      'One',
      'Two',
      'Three',
    ]);
    expect(parseInstructions('<ol><li>A</li><li>B</li></ol>')).toEqual(['A', 'B']);
  });

  it('cleans text and decodes numeric entities', () => {
    expect(cleanText('<b>Crème</b> br&#251;l&#xE9;e &frac12;')).toBe('Crème brûlée ½');
  });
});

describe('page text for the AI fallback', () => {
  it('drops scripts and navigation, keeps line structure, and caps the length', () => {
    const html =
      '<nav>Menu</nav><script>var x=1</script><h1>Soup</h1><p>Boil water.</p><li>1 onion</li>';
    expect(htmlToText(html)).toBe('Soup\nBoil water.\n1 onion');
    expect(htmlToText('<p>' + 'a'.repeat(50) + '</p>', 10)).toHaveLength(10);
  });

  it('reads og:image in either attribute order', () => {
    expect(ogImage(GRAPH_PAGE, null)).toBe('https://cdn.example.com/og.jpg');
    expect(ogImage('<meta content="/a.png" property="og:image">', 'https://x.com/r')).toBe(
      'https://x.com/a.png',
    );
  });
});
