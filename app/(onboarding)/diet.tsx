import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { useOnboardingStepAllowed, useOnboardingStore } from '@/data';
import { DIET_FLAGS, ONBOARDING_STEP_COUNT } from '@/domain/account';
import { Chip, OnboardingStep } from '@/ui';

export default function DietStep() {
  const flags = useOnboardingStore((s) => s.dietFlags);
  const toggle = useOnboardingStore((s) => s.toggleDietFlag);
  const clear = useOnboardingStore((s) => s.clearDietFlags);

  const allowed = useOnboardingStepAllowed(3);
  // Earlier answers missing (e.g. after a reload): start again at step 1.
  if (!allowed) return <Redirect href="/cycle-tracking" />;

  return (
    <OnboardingStep
      step={3}
      total={ONBOARDING_STEP_COUNT}
      title="Diet"
      description="Pick any that apply."
      onBack={() => router.back()}
      onNext={() => router.push('/goal')}
    >
      <View className="flex-row flex-wrap gap-2">
        <Chip label="None" selected={flags.length === 0} onPress={clear} />
        {DIET_FLAGS.map((f) => (
          <Chip
            key={f.id}
            label={f.label}
            selected={flags.includes(f.id)}
            onPress={() => toggle(f.id)}
          />
        ))}
      </View>
    </OnboardingStep>
  );
}
