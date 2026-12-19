import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import type { DayLogEntry } from '@/data';
import type { PlannedDay } from '@/domain/training';
import { estimateMinutes, startInputFromPlan } from '@/domain/training/session';

import { Button } from '../Button';
import { Card } from '../Card';
import { Text } from '../Text';
import { INTENSITY_LABELS } from '../train/labels';
import { useStartWorkout } from '../train/useStartWorkout';

export interface TodayWorkoutCardProps {
  /** Today's planned day (null on a rest day). */
  day: PlannedDay | null;
  /** Today's day_log row, for the finished state. */
  log: DayLogEntry | undefined;
  /** Name of the active program the day comes from, if any. */
  programName?: string;
}

/** "Lower body · Light · ~35 min · 5 exercises". Exported for tests. */
export function workoutMeta(day: PlannedDay): string {
  const minutes = estimateMinutes(day.exercises, day.finisher?.minutes ?? 0);
  const n = day.exercises.length;
  return `${day.title} · ${INTENSITY_LABELS[day.intensity]} · ~${minutes} min · ${n} ${n === 1 ? 'exercise' : 'exercises'}`;
}

/** Today's suggested workout (mockup 2): start it, or show it done / a rest day. */
export function TodayWorkoutCard({ day, log, programName }: TodayWorkoutCardProps) {
  const router = useRouter();
  const onStart = useStartWorkout();

  if (log && log.workoutCount > 0) {
    return (
      <Card className="gap-1" testID="today-workout-done">
        <Text variant="heading">Today&apos;s workout</Text>
        <Text colorClassName="text-success" className="font-semibold">
          Done ✓ · {log.workoutMinutes} min · {log.totalSets} {log.totalSets === 1 ? 'set' : 'sets'}
        </Text>
      </Card>
    );
  }

  if (!day) {
    return (
      <Card className="gap-1" testID="today-workout-rest">
        <Text variant="heading">Rest day</Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Browse routines"
          onPress={() => router.push('/train')}
          className="min-h-[44px] justify-center self-start active:opacity-80"
        >
          <Text className="font-semibold" colorClassName="text-primary">
            Browse routines ›
          </Text>
        </Pressable>
      </Card>
    );
  }

  return (
    <Card className="gap-2.5" testID="today-workout">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="heading">Today&apos;s workout</Text>
        <View className="rounded-pill bg-surface-2 px-2.5 py-1">
          <Text variant="caption">{programName ?? 'Suggested'}</Text>
        </View>
      </View>
      <Text variant="caption" muted>
        {workoutMeta(day)}
      </Text>
      <Button label="Start workout" onPress={() => onStart(startInputFromPlan(day))} />
    </Card>
  );
}
