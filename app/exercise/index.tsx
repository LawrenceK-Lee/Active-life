import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';

import { useExercisePick, useExercises, type ExerciseListItem } from '@/data';
import {
  DATASET_MUSCLES,
  MUSCLE_LABELS,
  isDatasetMuscle,
  type DatasetMuscle,
} from '@/domain/training';
import { Chip, Input, LoadingScreen, Text } from '@/ui';
import { ExerciseImage } from '@/ui/train/ExerciseImage';
import { DATASET_EQUIPMENT, equipmentLabel } from '@/ui/train/labels';

const ROW_HEIGHT = 72;

function primaryLabel(item: ExerciseListItem): string {
  const first = item.primaryMuscles.find(isDatasetMuscle);
  return first ? MUSCLE_LABELS[first] : (item.primaryMuscles[0] ?? '');
}

function Row({
  item,
  onPress,
  pick,
}: {
  item: ExerciseListItem;
  onPress: () => void;
  pick: boolean;
}) {
  const subtitle = `${primaryLabel(item)} · ${equipmentLabel(item.equipment)}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${subtitle}`}
      accessibilityHint={pick ? 'Adds this exercise' : 'Opens exercise details'}
      style={{ height: ROW_HEIGHT }}
      className="flex-row items-center gap-3 border-b border-border px-4 active:opacity-80"
    >
      <ExerciseImage
        path={item.imageStart}
        label={item.name}
        className="h-[52px] w-[52px] rounded-input"
      />
      <View className="flex-1">
        <Text className="font-semibold" numberOfLines={1}>
          {item.name}
        </Text>
        <Text variant="caption" muted numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Text muted>{pick ? '+' : '›'}</Text>
    </Pressable>
  );
}

export default function ExerciseLibraryScreen() {
  const router = useRouter();
  const { pick } = useLocalSearchParams<{ pick?: string }>();
  const pickMode = pick === '1';
  const deliver = useExercisePick((s) => s.deliver);
  const { data, isPending, isError, refetch } = useExercises();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<DatasetMuscle | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [pilates, setPilates] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter(
      (e) =>
        (!q || e.name.toLowerCase().includes(q)) &&
        (!muscle || e.primaryMuscles.includes(muscle)) &&
        (!equipment || e.equipment === equipment) &&
        (!pilates || e.category === 'pilates'),
    );
  }, [data, query, muscle, equipment, pilates]);

  if (isPending) return <LoadingScreen />;

  const open = (item: ExerciseListItem) => {
    if (pickMode) {
      deliver(item.slug);
      router.back();
      return;
    }
    router.push({ pathname: '/exercise/[slug]', params: { slug: item.slug } });
  };

  return (
    <View className="flex-1 gap-2 bg-bg pt-3">
      <View className="gap-2 px-4">
        {pickMode ? (
          <Text variant="caption" muted>
            Tap an exercise to add it.
          </Text>
        ) : null}
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder="Search exercises"
          accessibilityLabel="Search exercises"
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2 px-4 py-1"
        className="grow-0"
        accessibilityLabel="Filter by muscle"
      >
        <Chip label="All muscles" selected={muscle === null} onPress={() => setMuscle(null)} />
        <Chip
          label="Pilates"
          accessibilityLabel="Pilates exercises only"
          selected={pilates}
          onPress={() => setPilates((on) => !on)}
        />
        {DATASET_MUSCLES.map((m) => (
          <Chip
            key={m}
            label={MUSCLE_LABELS[m]}
            selected={muscle === m}
            onPress={() => setMuscle(muscle === m ? null : m)}
          />
        ))}
      </ScrollView>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2 px-4 py-1"
        className="grow-0"
        accessibilityLabel="Filter by equipment"
      >
        <Chip
          label="All equipment"
          selected={equipment === null}
          onPress={() => setEquipment(null)}
        />
        {DATASET_EQUIPMENT.map((e) => (
          <Chip
            key={e}
            label={equipmentLabel(e)}
            selected={equipment === e}
            onPress={() => setEquipment(equipment === e ? null : e)}
          />
        ))}
      </ScrollView>
      <Text variant="caption" muted className="px-4" accessibilityLiveRegion="polite">
        {isError ? "Couldn't load exercises." : `${filtered.length} exercises`}
      </Text>
      {isError ? (
        <Pressable
          onPress={() => void refetch()}
          accessibilityRole="button"
          className="min-h-[44px] justify-center px-4"
        >
          <Text colorClassName="text-primary">Try again</Text>
        </Pressable>
      ) : null}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.slug}
        renderItem={({ item }) => <Row item={item} pick={pickMode} onPress={() => open(item)} />}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
        initialNumToRender={12}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        className="flex-1"
        ListEmptyComponent={
          isError ? undefined : (
            <Text muted className="px-4 py-6 text-center">
              No exercises match.
            </Text>
          )
        }
      />
    </View>
  );
}
