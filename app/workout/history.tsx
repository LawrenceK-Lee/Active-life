import { useRouter } from 'expo-router';
import { FlatList, View } from 'react-native';

import { useSessionHistory } from '@/data';
import { LoadingScreen, Text } from '@/ui';
import { durationLabel, shortDate } from '@/ui/train/labels';
import { ListRow } from '@/ui/train/ListRow';

export default function HistoryScreen() {
  const router = useRouter();
  const { data, isPending, isError } = useSessionHistory();
  if (isPending) return <LoadingScreen />;
  return (
    <FlatList
      className="flex-1 bg-bg"
      contentContainerClassName="gap-2 px-4 py-4"
      data={data ?? []}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <ListRow
          title={item.title}
          subtitle={`${shortDate(item.date)} · ${durationLabel(item.durationSeconds)} · ${item.setCount} sets`}
          onPress={() => router.push({ pathname: '/workout/[id]', params: { id: item.id } })}
        />
      )}
      ListEmptyComponent={
        <View className="gap-1 py-6">
          <Text muted className="text-center">
            {isError ? "Couldn't load your history." : 'No finished workouts yet.'}
          </Text>
        </View>
      }
    />
  );
}
