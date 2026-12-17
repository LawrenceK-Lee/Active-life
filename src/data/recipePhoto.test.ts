import {
  canReadPhotoText,
  joinRecognisedText,
  NO_RECIPE_IN_PHOTO,
  recipeFromPhoto,
} from './recipePhoto';

const mockExtract = jest.fn<Promise<string[]>, [string]>();
const mockModule = { isSupported: true, extractTextFromImage: (uri: string) => mockExtract(uri) };
jest.mock('expo-text-extractor', () => mockModule);

beforeEach(() => {
  mockExtract.mockReset();
  mockModule.isSupported = true;
});

describe('joinRecognisedText', () => {
  it('treats iOS lines and Android blocks the same', () => {
    expect(joinRecognisedText(['Pancakes', '2 eggs'])).toBe('Pancakes\n2 eggs');
    expect(joinRecognisedText(['Pancakes\n2 eggs\r\n', '  ', ' Mix. '])).toBe(
      'Pancakes\n2 eggs\nMix.',
    );
  });
});

describe('recipeFromPhoto', () => {
  it('parses the recognised text into a recipe', async () => {
    mockExtract.mockResolvedValue([
      'Pancakes\nIngredients\n2 eggs\n1 cup flour',
      'Method\nMix and fry.',
    ]);
    const r = await recipeFromPhoto('file:///tmp/p.jpg');
    expect(mockExtract).toHaveBeenCalledWith('file:///tmp/p.jpg');
    expect(r).toMatchObject({
      title: 'Pancakes',
      ingredients: ['2 eggs', '1 cup flour'],
      instructions: ['Mix and fry.'],
      source: 'text',
    });
  });

  it('says so when the photo has no recipe', async () => {
    mockExtract.mockResolvedValue(['A blurry wall']);
    await expect(recipeFromPhoto('file:///x.jpg')).rejects.toThrow(NO_RECIPE_IN_PHOTO);
  });

  it('refuses on devices without text recognition', async () => {
    mockModule.isSupported = false;
    expect(canReadPhotoText()).toBe(false);
    await expect(recipeFromPhoto('file:///x.jpg')).rejects.toThrow(/can’t read text/);
    expect(mockExtract).not.toHaveBeenCalled();
  });
});
