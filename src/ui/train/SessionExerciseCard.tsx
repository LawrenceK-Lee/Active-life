import { Pressable, TextInput, View } from 'react-native';

import type { PrevSet } from '@/data';
import type { SessionExercise, SetPatch } from '@/domain/training/session';
import { useTheme } from '@/theme';

import { Card } from '../Card';
import { Text } from '../Text';

export interface SessionExerciseCardProps {
  exercise: SessionExercise;
  name: string;
  prev: PrevSet[] | undefined;
  onUpdate: (index: number, patch: SetPatch) => void;
  onToggle: (index: number) => void;
  onAddSet: () => void;
  onInfo: () => void;
  onSwap: () => void;
  onRemove: () => void;
}

function prevLabel(set: PrevSet | undefined): string {
  if (!set || (set.weightKg === null && set.reps === null)) return '—';
  return `${set.weightKg ?? 0}×${set.reps ?? 0}`;
}

function parseNumber(text: string): number | null {
  const value = Number(text.replace(',', '.'));
  return text.trim() === '' || !Number.isFinite(value) ? null : value;
}

function NumberCell({
  value,
  placeholder,
  label,
  decimal,
  onChange,
}: {
  value: number | null;
  placeholder: string;
  label: string;
  decimal?: boolean;
  onChange: (value: number | null) => void;
}) {
  const { colors } = useTheme();
  return (
    <TextInput
      value={value === null ? '' : String(value)}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      onChangeText={(text) => onChange(parseNumber(text))}
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      accessibilityLabel={label}
      selectTextOnFocus
      className="min-h-[44px] min-w-0 flex-1 rounded-input bg-surface-2 px-1 text-center text-body text-text"
    />
  );
}

/** One exercise in the active session: SET | PREV | KG | REPS | ✓ table. */
export function SessionExerciseCard({
  exercise,
  name,
  prev,
  onUpdate,
  onToggle,
  onAddSet,
  onInfo,
  onSwap,
  onRemove,
}: SessionExerciseCardProps) {
  return (
    <Card className="gap-2" testID={`exercise-${exercise.key}`}>
      <View className="flex-row items-center gap-1">
        <View className="flex-1">
          <Text variant="heading">{name}</Text>
          {exercise.targetReps ? (
            <Text variant="caption" muted>
              {exercise.sets.length} × {exercise.targetReps}
              {exercise.restSeconds ? ` · rest ${exercise.restSeconds}s` : ''}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={onInfo}
          accessibilityRole="button"
          accessibilityLabel={`About ${name}`}
          className="min-h-[44px] min-w-[44px] items-center justify-center"
        >
          <Text variant="heading" muted>
            ⓘ
          </Text>
        </Pressable>
      </View>
      {exercise.note ? (
        <Text variant="caption" muted>
          {exercise.note}
        </Text>
      ) : null}
      <View className="flex-row items-center gap-2 px-1">
        <Text variant="caption" muted className="w-8 text-center font-semibold">
          SET
        </Text>
        <Text variant="caption" muted className="w-14 text-center font-semibold">
          PREV
        </Text>
        <Text variant="caption" muted className="flex-1 text-center font-semibold">
          KG
        </Text>
        <Text variant="caption" muted className="flex-1 text-center font-semibold">
          REPS
        </Text>
        <View className="w-11" />
      </View>
      {exercise.sets.map((set, i) => {
        const p = prev?.[i];
        const n = i + 1;
        return (
          <View key={i} className="flex-row items-center gap-2 px-1">
            <Text className="w-8 text-center">{n}</Text>
            <Text variant="caption" muted className="w-14 text-center">
              {prevLabel(p)}
            </Text>
            <NumberCell
              value={set.weightKg}
              placeholder={p?.weightKg != null ? String(p.weightKg) : '—'}
              label={`Set ${n} weight in kilograms`}
              decimal
              onChange={(weightKg) => onUpdate(i, { weightKg })}
            />
            <NumberCell
              value={set.reps}
              placeholder={p?.reps != null ? String(p.reps) : '—'}
              label={`Set ${n} reps`}
              onChange={(reps) => onUpdate(i, { reps })}
            />
            <Pressable
              onPress={() => onToggle(i)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: set.completed }}
              accessibilityLabel={`Set ${n} done`}
              testID={`toggle-${exercise.key}-${i}`}
              className="h-11 w-11 items-center justify-center"
            >
              <View
                className={`h-6 w-6 items-center justify-center rounded-md border-[1.5px] ${set.completed ? 'border-success bg-success' : 'border-border'}`}
              >
                {set.completed ? (
                  <Text variant="caption" colorClassName="text-surface" className="font-bold">
                    ✓
                  </Text>
                ) : null}
              </View>
            </Pressable>
          </View>
        );
      })}
      <View className="flex-row items-center justify-between">
        <Pressable
          onPress={onAddSet}
          accessibilityRole="button"
          accessibilityLabel={`Add a set to ${name}`}
          className="min-h-[44px] justify-center px-2"
        >
          <Text variant="caption" colorClassName="text-primary" className="font-semibold">
            + Add set
          </Text>
        </Pressable>
        <View className="flex-row">
          <Pressable
            onPress={onSwap}
            accessibilityRole="button"
            accessibilityLabel={`Swap ${name}`}
            className="min-h-[44px] justify-center px-3"
          >
            <Text variant="caption" colorClassName="text-primary" className="font-semibold">
              Swap
            </Text>
          </Pressable>
          <Pressable
            onPress={onRemove}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${name}`}
            className="min-h-[44px] justify-center px-3"
          >
            <Text variant="caption" colorClassName="text-danger" className="font-semibold">
              Remove
            </Text>
          </Pressable>
        </View>
      </View>
    </Card>
  );
}
