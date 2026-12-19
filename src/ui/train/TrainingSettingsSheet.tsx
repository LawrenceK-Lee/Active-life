import { useState } from 'react';
import { View } from 'react-native';

import {
  EQUIPMENT_TIERS,
  TRAINING_LEVELS,
  useSetActiveProgram,
  useUpdateProfile,
  type TrainingPrefs,
} from '@/data';
import type { EquipmentTier, TrainingLevel } from '@/domain/training';

import { Button } from '../Button';
import { Chip } from '../Chip';
import { Text } from '../Text';
import { Toggle } from '../Toggle';
import { EQUIPMENT_TIER_LABELS, LEVEL_LABELS } from './labels';
import { Sheet } from './Sheet';

const DAY_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7];

export interface TrainingSettingsSheetProps {
  visible: boolean;
  prefs: TrainingPrefs;
  onClose: () => void;
}

/**
 * Days/week, level, equipment and the warm-up; saved to the profile. Also shows the active
 * program with Stop. Mount it when opening (the draft starts from `prefs`).
 */
export function TrainingSettingsSheet({ visible, prefs, onClose }: TrainingSettingsSheetProps) {
  const update = useUpdateProfile();
  const [days, setDays] = useState(prefs.daysPerWeek);
  const [level, setLevel] = useState<TrainingLevel>(prefs.level);
  const [equipment, setEquipment] = useState<EquipmentTier>(prefs.equipment);
  const [warmup, setWarmup] = useState(prefs.includeWarmup);
  const program = useSetActiveProgram();

  const save = () => {
    update.mutate(
      {
        training_days_per_week: days,
        training_level: level,
        training_equipment: equipment,
        include_warmup: warmup,
      },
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
      {prefs.activeProgram ? (
        <View className="flex-row items-center gap-3" testID="active-program">
          <View className="flex-1 gap-0.5">
            <Text className="font-semibold">Active program: {prefs.activeProgram.name}</Text>
            <Text variant="caption" muted>
              Your week follows this program. Stop to go back to suggested plans.
            </Text>
          </View>
          <Button
            label="Stop"
            variant="ghost"
            accessibilityLabel={`Stop ${prefs.activeProgram.name}`}
            onPress={() => program.stop()}
            loading={program.isPending}
          />
        </View>
      ) : null}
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
      <View className="flex-row items-center gap-3">
        <View className="flex-1 gap-0.5">
          <Text className="font-semibold">Include warm-up</Text>
          <Text variant="caption" muted>
            A short timed warm-up at the top of each workout
          </Text>
        </View>
        <Toggle
          testID="toggle-include-warmup"
          accessibilityLabel="Include warm-up"
          value={warmup}
          onValueChange={setWarmup}
        />
      </View>
    </Sheet>
  );
}
