import { Stack, useLocalSearchParams } from 'expo-router';

import { useExercise } from '@/data';
import { LoadingScreen, Screen, Text } from '@/ui';
import { ExerciseDetailView } from '@/ui/train/ExerciseDetailView';

export default function ExerciseDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { data, isPending, isError } = useExercise(slug);

  if (isPending) return <LoadingScreen />;
  if (isError || !data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Exercise' }} />
        <Text muted>{isError ? "Couldn't load this exercise." : 'Exercise not found.'}</Text>
      </Screen>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: data.name }} />
      <ExerciseDetailView exercise={data} />
    </>
  );
}
