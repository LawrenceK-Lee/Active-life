import { Pressable, View } from 'react-native';

import type { PlanItemStatus, Slot } from '@/domain/nutrition';

import { Text } from '../Text';
import { Sheet } from '../train/Sheet';
import { SLOT_LABEL } from './format';
import { ServingsStepper } from './ServingsStepper';

export interface SlotActionsSheetProps {
  visible: boolean;
  slot: Slot;
  title: string | null;
  status: PlanItemStatus | null;
  /** The slot holds a recipe (it can be eaten and resized). */
  hasRecipe: boolean;
  servings: number;
  onClose: () => void;
  onEaten: () => void;
  onSkip: () => void;
  onSwap: () => void;
  onCustom: () => void;
  onServings: (servings: number) => void;
  onClear: () => void;
}

export function ActionRow({
  label,
  caption,
  onPress,
  testID,
}: {
  label: string;
  caption?: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[48px] justify-center rounded-input bg-surface-2 px-4 py-2.5 active:opacity-80"
    >
      <Text className="font-semibold">{label}</Text>
      {caption ? (
        <Text variant="caption" muted>
          {caption}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Row actions for a planner slot: eaten, skip, swap, custom, servings, clear. */
export function SlotActionsSheet({
  visible,
  slot,
  title,
  status,
  hasRecipe,
  servings,
  onClose,
  onEaten,
  onSkip,
  onSwap,
  onCustom,
  onServings,
  onClear,
}: SlotActionsSheetProps) {
  const heading = title ? `${SLOT_LABEL[slot]} · ${title}` : SLOT_LABEL[slot];
  return (
    <Sheet visible={visible} title={heading} onClose={onClose}>
      <View className="gap-2">
        {hasRecipe && status !== 'eaten' ? (
          <ActionRow label="Mark eaten" onPress={onEaten} testID="action-eaten" />
        ) : null}
        {status !== 'skipped' ? (
          <ActionRow label="Skip" onPress={onSkip} testID="action-skip" />
        ) : null}
        <ActionRow
          label={hasRecipe ? 'Swap' : 'Choose a recipe'}
          caption="Other recipes that fit the rest of your day"
          onPress={onSwap}
          testID="action-swap"
        />
        <ActionRow
          label="Custom entry"
          caption="Something not in your recipes"
          onPress={onCustom}
          testID="action-custom"
        />
        {hasRecipe ? (
          <View className="min-h-[48px] flex-row items-center justify-between rounded-input bg-surface-2 px-4 py-1.5">
            <Text className="font-semibold">Servings</Text>
            <ServingsStepper value={servings} onChange={onServings} />
          </View>
        ) : null}
        {status ? <ActionRow label="Clear" onPress={onClear} testID="action-clear" /> : null}
      </View>
    </Sheet>
  );
}
