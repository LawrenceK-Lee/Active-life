import { Pressable, TextInput, View } from 'react-native';

import type { PrevSet } from '@/data';
import { formatClock, type SessionExercise, type SetPatch } from '@/domain/training/session';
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
  /** Timed (hold) exercise: each set runs a countdown instead of weight × reps inputs. */
  timed?: boolean;
  /** Countdown length per set, for timed exercises. */
  holdSeconds?: number;
  /** The running countdown when it belongs to this exercise. */
  timer?: { index: number; remainingSeconds: number } | null;
  onStartTimer?: (index: number) => void;
  onStopTimer?: () => void;
  /** Show the KG column (default). Off for mat/bodyweight moves until revealed. */
  showWeight?: boolean;
  /** Reveals the KG column for this exercise; shown as "+ kg" while it is hidden. */
  onShowWeight?: () => void;
}

/** "45 s" under a minute, else "1:30". */
export function holdLabel(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : formatClock(seconds);
}

function prevLabel(set: PrevSet | undefined, timed: boolean): string {
  if (timed) return set?.durationSeconds ? holdLabel(set.durationSeconds) : '—';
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

/**
 * A timed set: the target and a Start button; while running, the time left and Stop (logs the
 * time held); once done, the time logged.
 */
function TimedCell({
  n,
  name,
  holdSeconds,
  logged,
  remaining,
  onStart,
  onStop,
  testID,
}: {
  n: number;
  name: string;
  holdSeconds: number;
  logged: number | null;
  remaining: number | null;
  onStart: () => void;
  onStop: () => void;
  testID: string;
}) {
  if (remaining !== null) {
    return (
      <Pressable
        onPress={onStop}
        accessibilityRole="button"
        accessibilityLabel={`Set ${n}, ${formatClock(remaining)} left. Stop and log the time held`}
        testID={testID}
        className="min-h-[44px] flex-1 flex-row items-center justify-between rounded-input bg-accent px-3 active:opacity-80"
      >
        <Text
          className="font-semibold"
          colorClassName="text-accent-contrast"
          style={{ fontVariant: ['tabular-nums'] }}
          accessibilityRole="timer"
        >
          {formatClock(remaining)}
        </Text>
        <Text variant="caption" className="font-semibold" colorClassName="text-accent-contrast">
          Stop
        </Text>
      </Pressable>
    );
  }
  if (logged !== null) {
    return (
      <Pressable
        onPress={onStart}
        accessibilityRole="button"
        accessibilityLabel={`Set ${n}, held ${holdLabel(logged)}. Start again`}
        testID={testID}
        className="min-h-[44px] flex-1 items-center justify-center rounded-input bg-surface-2"
      >
        <Text style={{ fontVariant: ['tabular-nums'] }}>{holdLabel(logged)}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onStart}
      accessibilityRole="button"
      accessibilityLabel={`Start set ${n} of ${name}, ${holdLabel(holdSeconds)}`}
      testID={testID}
      className="min-h-[44px] flex-1 flex-row items-center justify-between rounded-input bg-surface-2 px-3 active:opacity-80"
    >
      <Text style={{ fontVariant: ['tabular-nums'] }}>{formatClock(holdSeconds)}</Text>
      <Text variant="caption" className="font-semibold" colorClassName="text-primary">
        Start
      </Text>
    </Pressable>
  );
}

/**
 * One exercise in the active session: SET | PREV | KG | REPS | ✓ table (SET | PREV | REPS | ✓
 * while the weight column is hidden, SET | PREV | TIME | ✓ when timed).
 */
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
  timed = false,
  holdSeconds = 30,
  timer = null,
  onStartTimer,
  onStopTimer,
  showWeight = true,
  onShowWeight,
}: SessionExerciseCardProps) {
  const weightHidden = !timed && !showWeight;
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
        {timed ? (
          <Text variant="caption" muted className="flex-1 text-center font-semibold">
            TIME
          </Text>
        ) : (
          <>
            {weightHidden ? null : (
              <Text variant="caption" muted className="flex-1 text-center font-semibold">
                KG
              </Text>
            )}
            <Text variant="caption" muted className="flex-1 text-center font-semibold">
              REPS
            </Text>
          </>
        )}
        <View className="w-11" />
      </View>
      {exercise.sets.map((set, i) => {
        const p = prev?.[i];
        const n = i + 1;
        return (
          <View key={i} className="flex-row items-center gap-2 px-1">
            <Text className="w-8 text-center">{n}</Text>
            <Text variant="caption" muted className="w-14 text-center">
              {prevLabel(p, timed)}
            </Text>
            {timed ? (
              <TimedCell
                n={n}
                name={name}
                holdSeconds={holdSeconds}
                logged={set.completed ? (set.durationSeconds ?? null) : null}
                remaining={timer?.index === i ? timer.remainingSeconds : null}
                onStart={() => onStartTimer?.(i)}
                onStop={() => onStopTimer?.()}
                testID={`timer-${exercise.key}-${i}`}
              />
            ) : (
              <>
                {weightHidden ? null : (
                  <NumberCell
                    value={set.weightKg}
                    placeholder={p?.weightKg != null ? String(p.weightKg) : '—'}
                    label={`Set ${n} weight in kilograms`}
                    decimal
                    onChange={(weightKg) => onUpdate(i, { weightKg })}
                  />
                )}
                <NumberCell
                  value={set.reps}
                  placeholder={p?.reps != null ? String(p.reps) : '—'}
                  label={`Set ${n} reps`}
                  onChange={(reps) => onUpdate(i, { reps })}
                />
              </>
            )}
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
        <View className="flex-row">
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
          {weightHidden && onShowWeight ? (
            <Pressable
              onPress={onShowWeight}
              accessibilityRole="button"
              accessibilityLabel={`Log weight for ${name}`}
              testID={`show-weight-${exercise.key}`}
              className="min-h-[44px] justify-center px-2"
            >
              <Text variant="caption" colorClassName="text-primary" className="font-semibold">
                + kg
              </Text>
            </Pressable>
          ) : null}
        </View>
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
