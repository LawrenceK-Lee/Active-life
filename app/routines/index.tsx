import { useRouter } from 'expo-router';
import { FlatList, Pressable, View } from 'react-native';

import {
  fetchRoutine,
  todayLocalIso,
  useActiveSession,
  useRoutines,
  useSession,
  useWorkoutStore,
} from '@/data';
import { startInputFromRoutine } from '@/domain/training/session';
import { Button, LoadingScreen, Text } from '@/ui';
import { confirmAction } from '@/ui/train/confirm';
import { useWithWarmup } from '@/ui/train/useStartWorkout';

export default function RoutinesScreen() {
  const router = useRouter();
  const { session: auth } = useSession();
  const { data, isPending, isError } = useRoutines();
  const active = useActiveSession();
  const start = useWorkoutStore((s) => s.start);
  const withWarmup = useWithWarmup();

  if (isPending) return <LoadingScreen />;

  const startRoutine = async (id: string) => {
    if (!auth) return;
    if (active) {
      const ok = await confirmAction({
        title: 'A workout is in progress',
        message: 'Starting this routine discards the current workout.',
        confirmLabel: 'Start anyway',
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      const routine = await fetchRoutine(id);
      if (!routine) return;
      start(withWarmup(startInputFromRoutine(routine, todayLocalIso())), auth.user.id);
      router.push('/workout/session');
    } catch {
      // The list stays; the user can retry.
    }
  };

  return (
    <FlatList
      className="flex-1 bg-bg"
      contentContainerClassName="gap-2 px-4 py-4"
      data={data ?? []}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <Button
          label="New routine"
          onPress={() => router.push({ pathname: '/routines/[id]', params: { id: 'new' } })}
          className="mb-2"
        />
      }
      renderItem={({ item }) => (
        <View className="flex-row items-center gap-2 rounded-card border border-border bg-surface px-[14px] py-2">
          <Pressable
            className="min-h-[44px] flex-1 justify-center"
            onPress={() => router.push({ pathname: '/routines/[id]', params: { id: item.id } })}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${item.name}, ${item.exerciseCount} exercises`}
          >
            <Text className="font-semibold">{item.name}</Text>
            <Text variant="caption" muted>
              {item.exerciseCount} exercises
              {item.source === 'suggested' ? ' · from a suggested day' : ''}
            </Text>
          </Pressable>
          <Button
            label="Start"
            accessibilityLabel={`Start ${item.name}`}
            onPress={() => void startRoutine(item.id)}
            disabled={item.exerciseCount === 0}
          />
        </View>
      )}
      ListEmptyComponent={
        <Text muted className="py-6 text-center">
          {isError
            ? "Couldn't load your routines."
            : 'No routines yet. Create one to reuse a workout.'}
        </Text>
      }
    />
  );
}
