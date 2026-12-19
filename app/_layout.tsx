import '../global.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, signOut, useGate, useThemeProfileSync } from '@/data';
import { ThemeProvider, useTheme } from '@/theme';
import { Button, Card, LoadingScreen, Screen, Text } from '@/ui';

function ProfileError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']} className="justify-center">
      <Card className="gap-3">
        <Text variant="heading">Couldn&apos;t load your profile</Text>
        <Text variant="caption" muted>
          {message}
        </Text>
        <Button label="Try again" onPress={onRetry} />
        <Button label="Sign out" variant="ghost" onPress={() => void signOut().catch(() => {})} />
      </Card>
    </Screen>
  );
}

function ThemedStack() {
  // Native headers and the StatusBar can't take className, so they read raw theme colours.
  const { colors, scheme } = useTheme();
  const { gate, error, retry } = useGate();
  useThemeProfileSync();

  const statusBar = <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
  if (error) {
    return (
      <>
        {statusBar}
        <ProfileError message={error.message} onRetry={retry} />
      </>
    );
  }
  if (gate === 'loading') {
    return (
      <>
        {statusBar}
        <LoadingScreen />
      </>
    );
  }

  // Exactly one group is reachable for each gate; expo-router redirects away from the rest.
  return (
    <>
      {statusBar}
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Protected guard={gate === 'app'}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="partner" options={{ title: 'Partner' }} />
          <Stack.Screen name="privacy" options={{ title: 'Privacy policy' }} />
          <Stack.Screen name="delete-account" options={{ title: 'Delete account' }} />
          <Stack.Screen name="exercise/index" options={{ title: 'Exercise library' }} />
          <Stack.Screen name="exercise/[slug]" options={{ title: 'Exercise' }} />
          <Stack.Screen name="routines/index" options={{ title: 'My routines' }} />
          <Stack.Screen name="routines/[id]" options={{ title: 'Routine' }} />
          <Stack.Screen name="programs/index" options={{ title: 'Programs' }} />
          <Stack.Screen name="programs/[id]" options={{ title: 'Program' }} />
          <Stack.Screen name="workout/session" options={{ title: 'Workout' }} />
          <Stack.Screen name="workout/history" options={{ title: 'History' }} />
          <Stack.Screen name="workout/[id]" options={{ title: 'Workout' }} />
          <Stack.Screen name="recipe/[id]" options={{ title: 'Recipe' }} />
          <Stack.Screen name="recipe/edit" options={{ title: 'Recipe' }} />
        </Stack.Protected>
        <Stack.Protected guard={gate === 'auth'}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={gate === 'username'}>
          {/* Can't be skipped or backed out of: no header, no swipe-back. Sign out is the exit. */}
          <Stack.Screen
            name="create-username"
            options={{ headerShown: false, gestureEnabled: false }}
          />
        </Stack.Protected>
        <Stack.Protected guard={gate === 'onboarding'}>
          <Stack.Screen
            name="(onboarding)"
            options={{ headerShown: false, gestureEnabled: false }}
          />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <AuthProvider>
          {/* Profile ↔ theme sync lives in src/data (useThemeProfileSync), not in src/theme. */}
          <ThemeProvider>
            <ThemedStack />
          </ThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
