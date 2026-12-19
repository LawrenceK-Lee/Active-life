import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { type ColorValue, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCycleEnabled } from '@/data';
import { visibleTabs } from '@/domain/tabs';
import { useTheme } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(inactive: IconName, focusedName: IconName) {
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return (
      <Ionicons
        name={focused ? focusedName : inactive}
        size={22}
        color={typeof color === 'string' ? color : undefined}
      />
    );
  }
  return TabIcon;
}

/** Gear in every tab's header, so Settings is one tap away wherever you are. */
function SettingsHeaderButton() {
  const { colors } = useTheme();
  return (
    <Link href="/settings" asChild>
      <Pressable
        testID="header-settings"
        accessibilityRole="button"
        accessibilityLabel="Settings"
        hitSlop={8}
        style={{
          minHeight: 44,
          minWidth: 44,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 8,
        }}
      >
        <Ionicons name="settings-outline" size={22} color={colors.text} />
      </Pressable>
    </Link>
  );
}

export default function TabsLayout() {
  // The tab bar and headers can't take className, so they read raw theme colours.
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = insets.bottom + 8;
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
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 60 + bottomPad,
          paddingTop: 6,
          paddingBottom: bottomPad,
        },
        tabBarLabelStyle: { fontSize: 11, lineHeight: 14, fontWeight: '600' },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        headerRight: () => <SettingsHeaderButton />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: tabIcon('today-outline', 'today'),
        }}
      />
      <Tabs.Screen
        name="cycle"
        options={{
          title: 'Cycle',
          href: showCycle ? undefined : null,
          tabBarIcon: tabIcon('water-outline', 'water'),
        }}
      />
      <Tabs.Screen
        name="train"
        options={{ title: 'Train', tabBarIcon: tabIcon('barbell-outline', 'barbell') }}
      />
      <Tabs.Screen
        name="eat"
        options={{ title: 'Eat', tabBarIcon: tabIcon('restaurant-outline', 'restaurant') }}
      />
      <Tabs.Screen
        name="calendar"
        options={{ title: 'Calendar', tabBarIcon: tabIcon('calendar-outline', 'calendar') }}
      />
    </Tabs>
  );
}
