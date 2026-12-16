import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

// Entering the group (e.g. when the gate moves on from create-username) always opens step 1.
export const unstable_settings = { initialRouteName: 'cycle-tracking' };

export default function OnboardingLayout() {
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      {/* Step 1 has no Back: swiping back there would leave onboarding. */}
      <Stack.Screen name="cycle-tracking" options={{ gestureEnabled: false }} />
      <Stack.Screen name="country" />
      <Stack.Screen name="diet" />
      <Stack.Screen name="goal" />
      <Stack.Screen name="training-days" />
    </Stack>
  );
}
