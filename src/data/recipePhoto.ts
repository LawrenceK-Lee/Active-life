// Photo recipe import, done on the phone: the OS text recogniser (Apple Vision on iOS, ML Kit on
// Android) reads the photo, then the text parser builds the recipe. Nothing is uploaded and no AI
// service is involved.
import { requireOptionalNativeModule } from 'expo';

import { recipeFromText } from '@/domain/nutrition/recipeText';
import type { ImportedRecipe } from '@/domain/nutrition/importTypes';

type TextExtractor = typeof import('expo-text-extractor');

let extractor: TextExtractor | null | undefined;

/**
 * Loaded on first use: the native module is missing on web and in builds made before it was added,
 * and requiring it there throws.
 */
function loadExtractor(): TextExtractor | null {
  if (extractor === undefined) {
    // Expo Go and web lack the native module: check first, because requiring the package there
    // throws inside expo-modules-core and the error is logged even when caught.
    if (!requireOptionalNativeModule('ExpoTextExtractor')) {
      extractor = null;
      return extractor;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      extractor = require('expo-text-extractor') as TextExtractor;
    } catch {
      extractor = null;
    }
  }
  return extractor;
}

/** True when this device can read text from photos. */
export function canReadPhotoText(): boolean {
  return loadExtractor()?.isSupported ?? false;
}

export const NO_RECIPE_IN_PHOTO =
  'Couldn’t find a recipe in that photo. Try a clearer, straight-on photo that shows the ingredients and method.';

/**
 * iOS returns one string per line, Android one per block of lines. Either way, one line per entry.
 */
export function joinRecognisedText(parts: readonly string[]): string {
  return parts
    .flatMap((p) => p.split(/\r?\n/))
    .map((l) => l.trim())
    .filter((l) => l !== '')
    .join('\n');
}

/** Reads the photo at `uri` and parses a recipe from it. Throws with a readable message. */
export async function recipeFromPhoto(uri: string): Promise<ImportedRecipe> {
  const mod = loadExtractor();
  if (!mod?.isSupported) {
    throw new Error('This device can’t read text from photos. Paste a link instead.');
  }
  const parts = await mod.extractTextFromImage(uri);
  const recipe = recipeFromText(joinRecognisedText(parts));
  if (!recipe) throw new Error(NO_RECIPE_IN_PHOTO);
  return recipe;
}
