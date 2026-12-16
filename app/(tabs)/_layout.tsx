import { Link } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Pressable, Text } from 'react-native';

import { useCycleEnabled } from '@/data';
import { visibleTabs } from '@/domain/tabs';
import { useTheme } from '@/theme';

function SettingsHeaderButton() {
  const { colors } = useTheme();
  return (
    <Link href="/settings" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Settings"
        hitSlop={8}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }}
      >
        <Text style={{ color: colors.primary, fontSize: 15, fontWeight: '600' }}>Settings</Text>
      </Pressable>
    </Link>
  );
}

export default function TabsLayout() {
  // The tab bar and headers can't take className, so they read raw theme colours.
  const { colors } = useTheme();
  // SPEC §9a: with cycle tracking off the Cycle tab is hidden (the route still explains itself).
  const showCycle = visibleTabs(useCycleEnabled()).includes('cycle');
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Today', headerRight: () => <SettingsHeaderButton /> }}
      />
      <Tabs.Screen name="cycle" options={{ title: 'Cycle', href: showCycle ? undefined : null }} />
      <Tabs.Screen name="train" options={{ title: 'Train' }} />
      <Tabs.Screen name="eat" options={{ title: 'Eat' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
    </Tabs>
  );
}
