import { useState } from 'react';
import { View } from 'react-native';

import { EQUIPMENT_TIERS, TRAINING_LEVELS, useUpdateProfile, type TrainingPrefs } from '@/data';
import type { EquipmentTier, TrainingLevel } from '@/domain/training';

import { Button } from '../Button';
import { Chip } from '../Chip';
import { Text } from '../Text';
import { EQUIPMENT_TIER_LABELS, LEVEL_LABELS } from './labels';
import { Sheet } from './Sheet';

const DAY_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7];

export interface TrainingSettingsSheetProps {
  visible: boolean;
  prefs: TrainingPrefs;
  onClose: () => void;
}

/** Days/week, level and equipment; saved to the profile. Mount it when opening (the draft starts from `prefs`). */
export function TrainingSettingsSheet({ visible, prefs, onClose }: TrainingSettingsSheetProps) {
  const update = useUpdateProfile();
  const [days, setDays] = useState(prefs.daysPerWeek);
  const [level, setLevel] = useState<TrainingLevel>(prefs.level);
  const [equipment, setEquipment] = useState<EquipmentTier>(prefs.equipment);

  const save = () => {
    update.mutate(
      { training_days_per_week: days, training_level: level, training_equipment: equipment },
      { onSuccess: onClose },
    );
  };

  return (
    <Sheet
      visible={visible}
      title="Training settings"
      onClose={onClose}
      footer={
        <>
          {update.isError ? (
            <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
              Couldn&apos;t save. Please try again.
            </Text>
          ) : null}
          <Button label="Save" onPress={save} loading={update.isPending} />
        </>
      }
    >
      <View className="gap-2">
        <Text className="font-semibold">Days per week</Text>
        <Text variant="caption" muted>
          0 means you pick your own workouts.
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {DAY_OPTIONS.map((n) => (
            <Chip
              key={n}
              label={String(n)}
              accessibilityLabel={`${n} days per week`}
              selected={days === n}
              onPress={() => setDays(n)}
              className="min-w-[44px]"
            />
          ))}
        </View>
      </View>
      <View className="gap-2">
        <Text className="font-semibold">Level</Text>
        <View className="flex-row flex-wrap gap-2">
          {TRAINING_LEVELS.map((l) => (
            <Chip
              key={l}
              label={LEVEL_LABELS[l]}
              selected={level === l}
              onPress={() => setLevel(l)}
            />
          ))}
        </View>
      </View>
      <View className="gap-2">
        <Text className="font-semibold">Equipment</Text>
        <View className="flex-row flex-wrap gap-2">
          {EQUIPMENT_TIERS.map((e) => (
            <Chip
              key={e}
              label={EQUIPMENT_TIER_LABELS[e]}
              selected={equipment === e}
              onPress={() => setEquipment(e)}
            />
          ))}
        </View>
      </View>
    </Sheet>
  );
}
