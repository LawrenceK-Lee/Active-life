import { router } from 'expo-router';
import { View } from 'react-native';

import { useOnboardingStore } from '@/data';
import { ONBOARDING_STEP_COUNT } from '@/domain/account';
import { Card, Chip, OnboardingStep, Text } from '@/ui';

export default function CycleTrackingStep() {
  const value = useOnboardingStore((s) => s.cycleTracking);
  const set = useOnboardingStore((s) => s.setCycleTracking);

  return (
    <OnboardingStep
      step={1}
      total={ONBOARDING_STEP_COUNT}
      title="Cycle tracking"
      description="Do you want to track your period/cycle?"
      nextDisabled={value === null}
      onNext={() => router.push('/country')}
    >
      <View accessibilityRole="radiogroup" className="flex-row gap-2">
        <Chip label="Yes" selected={value === true} onPress={() => set(true)} />
        <Chip label="No" selected={value === false} onPress={() => set(false)} />
      </View>
      <Card className="gap-2">
        <Text variant="caption" muted>
          You can turn this off later in Settings. Hiding it keeps your data.
        </Text>
        <Text variant="caption" muted>
          Predictions are estimates and not medical or contraceptive advice.
        </Text>
      </Card>
    </OnboardingStep>
  );
}
