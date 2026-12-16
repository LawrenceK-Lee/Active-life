import { Pressable, View } from 'react-native';

import type { RecipeLite, Slot, SwapOption } from '@/domain/nutrition';

import { Text } from '../Text';
import { Sheet } from '../train/Sheet';
import { formatInt, formatServings, SLOT_LABEL } from './format';

export interface SwapSheetProps {
  visible: boolean;
  slot: Slot;
  options: readonly SwapOption[];
  onPick: (recipe: RecipeLite, servings: number) => void;
  onChooseAny: () => void;
  onClose: () => void;
}

function kcalText(recipe: RecipeLite, servings: number): string {
  const kcal = recipe.perServing.kcal;
  return [formatServings(servings), kcal != null ? `${formatInt(kcal * servings)} kcal` : null]
    .filter(Boolean)
    .join(' · ');
}

/** swapOptions for a slot with their reasons, plus "Choose any recipe…". */
export function SwapSheet({
  visible,
  slot,
  options,
  onPick,
  onChooseAny,
  onClose,
}: SwapSheetProps) {
  return (
    <Sheet visible={visible} title={`Swap ${SLOT_LABEL[slot].toLowerCase()}`} onClose={onClose}>
      <View className="gap-2" testID="swap-sheet">
        {options.length === 0 ? (
          <Text variant="caption" muted>
            No other recipes fit this slot yet.
          </Text>
        ) : null}
        {options.map((o) => {
          const reasons = o.reasons.filter((r) => !/servings$/.test(r));
          return (
            <Pressable
              key={o.recipe.id}
              accessibilityRole="button"
              accessibilityLabel={`${o.recipe.title}, ${kcalText(o.recipe, o.servings)}`}
              onPress={() => onPick(o.recipe, o.servings)}
              className="min-h-[52px] gap-0.5 rounded-input bg-surface-2 px-4 py-2.5 active:opacity-80"
            >
              <Text className="font-semibold">{o.recipe.title}</Text>
              <Text variant="caption" muted>
                {kcalText(o.recipe, o.servings)}
              </Text>
              {reasons.length > 0 ? (
                <Text variant="caption" muted className="text-[11px] italic">
                  {reasons.join(' · ')}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose any recipe…"
          onPress={onChooseAny}
          className="min-h-[48px] justify-center px-1 active:opacity-80"
        >
          <Text className="font-semibold" colorClassName="text-primary">
            Choose any recipe…
          </Text>
        </Pressable>
      </View>
    </Sheet>
  );
}
