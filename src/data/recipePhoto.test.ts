import {
  canReadPhotoText,
  joinRecognisedText,
  NO_RECIPE_IN_PHOTO,
  recipeFromPhoto,
} from './recipePhoto';

const mockExtract = jest.fn<Promise<string[]>, [string]>();
const mockModule = { isSupported: true, extractTextFromImage: (uri: string) => mockExtract(uri) };
jest.mock('expo-text-extractor', () => mockModule);
// Whether the native module is present: true in a dev build, false in Expo Go and on web.
let mockHasNative = true;
jest.mock('expo', () => ({ requireOptionalNativeModule: () => (mockHasNative ? {} : null) }));

beforeEach(() => {
  mockExtract.mockReset();
  mockModule.isSupported = true;
  mockHasNative = true;
});

describe('without the native module (Expo Go, web)', () => {
  it('reports no photo reading', () => {
    jest.isolateModules(() => {
      mockHasNative = false;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('./recipePhoto') as typeof import('./recipePhoto');
      expect(mod.canReadPhotoText()).toBe(false);
    });
  });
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
