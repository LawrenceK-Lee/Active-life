import { Screen, Text } from '@/ui';

// Settings is reached from the header-right button set in app/(tabs)/_layout.tsx.
export default function TodayScreen() {
  return (
    <Screen>
      <Text variant="title">Today</Text>
      <Text muted>Coming soon.</Text>
    </Screen>
  );
}
