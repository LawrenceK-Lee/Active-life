import { Pressable, View } from 'react-native';

import type { FindRecipeHint } from '@/domain/nutrition';

import { Text } from '../Text';
import { SLOT_LABEL } from './format';

export interface HintCardProps {
  hint: FindRecipeHint;
  readOnly: boolean;
  onFindRecipe: () => void;
  onAddCustom: () => void;
}

function SmallButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[36px] items-center justify-center rounded-pill border-[1.5px] border-accent px-3 py-1.5 active:opacity-80"
    >
      <Text variant="caption" className="font-semibold" colorClassName="text-accent">
        {label}
      </Text>
    </Pressable>
  );
}

/** Dashed accent card for a slot no recipe fits (FindRecipeHint). */
export function HintCard({ hint, readOnly, onFindRecipe, onAddCustom }: HintCardProps) {
  return (
    <View
      testID={`hint-${hint.slot}`}
      className="gap-2 rounded-input border-[1.5px] border-dashed border-accent p-2.5"
    >
      <Text variant="caption">
        <Text variant="caption" className="font-bold">
          {SLOT_LABEL[hint.slot]}:{' '}
        </Text>
        {hint.message}
      </Text>
      {readOnly ? null : (
        <View className="flex-row gap-2">
          <SmallButton label="Find a recipe" onPress={onFindRecipe} />
          <SmallButton label="Add custom" onPress={onAddCustom} />
        </View>
      )}
    </View>
  );
}
