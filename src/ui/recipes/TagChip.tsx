import { View } from 'react-native';

import { Text } from '../Text';

/** Tags highlighted with the accent colour (mockup 6: high-iron). */
const ACCENT_TAGS = new Set(['high-iron']);

/** Read-only tag label for cards and recipe detail. */
export function TagChip({ name }: { name: string }) {
  const accent = ACCENT_TAGS.has(name);
  return (
    <View className={`rounded-pill px-2.5 py-1 ${accent ? 'bg-accent' : 'bg-surface-2'}`}>
      <Text variant="caption" colorClassName={accent ? 'text-accent-contrast' : 'text-text'}>
        {name}
      </Text>
    </View>
  );
}

/** Meal types then tags, without duplicates (a recipe may carry "dinner" as both). */
export function displayTags(mealTypes: readonly string[], tags: readonly string[]): string[] {
  return [...new Set([...mealTypes, ...tags])];
}
