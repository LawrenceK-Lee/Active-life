import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { useExerciseMap, useSessionDetail } from '@/data';
import { muscleLoad } from '@/domain/training';
import { Card, LoadingScreen, Screen, Text } from '@/ui';
import { BodyHeatMap, MuscleLegend } from '@/ui/train/BodyHeatMap';
import { durationLabel, shortDate } from '@/ui/train/labels';
import { holdLabel } from '@/ui/train/SessionExerciseCard';

/** Read-only view of a finished session. */
export default function SessionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isPending, isError } = useSessionDetail(id);
  const exercises = useExerciseMap();
  if (isPending) return <LoadingScreen />;
  if (isError || !data) {
    return (
      <Screen>
        <Text muted>{isError ? "Couldn't load this workout." : 'Workout not found.'}</Text>
      </Screen>
    );
  }
  const groups: { slug: string; sets: typeof data.sets }[] = [];
  for (const set of data.sets) {
    const last = groups[groups.length - 1];
    if (last && last.slug === set.slug) last.sets.push(set);
    else groups.push({ slug: set.slug, sets: [set] });
  }
  const counts = new Map<string, number>();
  for (const s of data.sets) counts.set(s.slug, (counts.get(s.slug) ?? 0) + 1);
  const load = muscleLoad(
    [...counts].flatMap(([slug, sets]) => {
      const exercise = exercises.get(slug);
      return exercise ? [{ exercise, sets }] : [];
    }),
  );
  return (
    <Screen scroll>
      <Stack.Screen options={{ title: data.title }} />
      <View className="gap-1">
        <Text variant="title">{data.title}</Text>
        <Text muted>
          {shortDate(data.date)} · {durationLabel(data.durationSeconds)} · {data.setCount} sets
        </Text>
      </View>
      {groups.map((group, gi) => (
        <Card key={`${group.slug}-${gi}`} className="gap-1">
          <Text variant="heading">{exercises.get(group.slug)?.name ?? group.slug}</Text>
          {group.sets.map((s, i) => (
            <View key={i} className="min-h-[28px] flex-row items-center gap-3">
              <Text muted className="w-8">
                {i + 1}
              </Text>
              <Text>
                {s.durationSeconds !== null
                  ? holdLabel(s.durationSeconds)
                  : `${s.weightKg !== null ? `${s.weightKg} kg` : '—'} × ${s.reps ?? '—'}`}
              </Text>
            </View>
          ))}
        </Card>
      ))}
      {data.sets.length === 0 ? <Text muted>No sets were logged.</Text> : null}
      {data.sets.length > 0 ? (
        <Card className="gap-2">
          <Text variant="heading">Muscles worked</Text>
          <View className="flex-row items-center gap-3">
            <BodyHeatMap load={load} scale={0.38} />
            <View className="flex-1">
              <MuscleLegend load={load} />
            </View>
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}
