import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { useFinishOnboarding, useOnboardingStepAllowed, useOnboardingStore } from '@/data';
import { ONBOARDING_STEP_COUNT, TRAINING_DAYS } from '@/domain/account';
import { Chip, OnboardingStep } from '@/ui';

export default function TrainingDaysStep() {
  const days = useOnboardingStore((s) => s.trainingDays);
  const set = useOnboardingStore((s) => s.setTrainingDays);
  const finish = useFinishOnboarding();

  const allowed = useOnboardingStepAllowed(5);
  // Earlier answers missing (e.g. after a reload): start again at step 1.
  if (!allowed) return <Redirect href="/cycle-tracking" />;

  return (
    <OnboardingStep
      step={5}
      total={ONBOARDING_STEP_COUNT}
      title="Training days"
      description="How many days a week do you want to train?"
      nextLabel="Finish"
      loading={finish.isPending}
      error={finish.error?.message}
      onBack={() => router.back()}
      // Saving onboarded_at moves the gate on to the tabs.
      onNext={() => finish.mutate()}
    >
      <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
        {TRAINING_DAYS.map((d) => (
          <Chip
            key={d}
            label={String(d)}
            accessibilityLabel={`${d} days a week`}
            selected={days === d}
            onPress={() => set(d)}
          />
        ))}
      </View>
    </OnboardingStep>
  );
}
