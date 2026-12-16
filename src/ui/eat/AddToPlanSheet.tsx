import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { addDays, diffDays } from '@/domain/dates';
import type { Slot } from '@/domain/nutrition';

import { Button } from '../Button';
import { Chip } from '../Chip';
import { Text } from '../Text';
import { Sheet } from '../train/Sheet';
import { DISPLAY_SLOTS, SLOT_LABEL, dayLabel } from './format';
import { ServingsStepper } from './ServingsStepper';

export type AddToPlanChoice = { date: string; slot: Slot; servings: number };

export interface AddToPlanSheetProps {
  visible: boolean;
  recipeTitle: string;
  /** The recipe's meal types; the first one is the default slot. */
  mealTypes: readonly Slot[];
  today: string;
  /** Monday of this week (the picker offers the rest of this week and next week). */
  weekStart: string;
  saving?: boolean;
  error?: string | null;
  onAdd: (choice: AddToPlanChoice) => void;
  onClose: () => void;
}

/** Day (this week and next), slot and servings for a pinned planned item. */
function AddToPlanForm({
  visible,
  recipeTitle,
  mealTypes,
  today,
  weekStart,
  saving,
  error,
  onAdd,
  onClose,
}: AddToPlanSheetProps) {
  const defaultSlot: Slot = mealTypes[0] ?? 'dinner';
  const [date, setDate] = useState(today);
  const [slot, setSlot] = useState<Slot>(defaultSlot);
  const [servings, setServings] = useState(1);

  // Today through the end of next week (past days of this week are left out).
  const days = Array.from({ length: 14 }, (_, i) => addDays(weekStart, i)).filter(
    (d) => diffDays(d, today) >= 0,
  );

  return (
    <Sheet
      visible={visible}
      title="Add to plan"
      onClose={onClose}
      footer={
        <Button
          label="Add to plan"
          testID="add-to-plan-confirm"
          loading={saving}
          onPress={() => onAdd({ date, slot, servings })}
        />
      }
    >
      <Text muted>{recipeTitle}</Text>
      <View className="gap-2">
        <Text className="font-semibold">Day</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2"
        >
          {days.map((d) => (
            <Chip
              key={d}
              testID={`plan-day-${d}`}
              label={d === today ? `Today · ${dayLabel(d)}` : dayLabel(d)}
              selected={d === date}
              onPress={() => setDate(d)}
            />
          ))}
        </ScrollView>
      </View>
      <View className="gap-2">
        <Text className="font-semibold">Meal</Text>
        <View className="flex-row flex-wrap gap-2">
          {DISPLAY_SLOTS.map((s) => (
            <Chip
              key={s}
              testID={`plan-slot-${s}`}
              label={SLOT_LABEL[s]}
              selected={s === slot}
              onPress={() => setSlot(s)}
            />
          ))}
        </View>
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="font-semibold">Servings</Text>
        <ServingsStepper value={servings} onChange={setServings} />
      </View>
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Sheet>
  );
}

/** Mounts the form only while open, so every opening starts fresh. */
export function AddToPlanSheet(props: AddToPlanSheetProps) {
  return props.visible ? <AddToPlanForm {...props} /> : null;
}
