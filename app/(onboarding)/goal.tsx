import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { useOnboardingStepAllowed, useOnboardingStore } from '@/data';
import {
  ACTIVITY_LEVELS,
  GOALS,
  ONBOARDING_STEP_COUNT,
  checkBirthYear,
  checkHeightCm,
  checkWeightKg,
} from '@/domain/account';
import { Card, Chip, Input, OnboardingStep, Text } from '@/ui';

const errorOf = (c: { ok: true } | { ok: false; message: string }) =>
  c.ok ? undefined : c.message;

export default function GoalStep() {
  const goal = useOnboardingStore((s) => s.goal);
  const activity = useOnboardingStore((s) => s.activityLevel);
  const heightCm = useOnboardingStore((s) => s.heightCm);
  const weightKg = useOnboardingStore((s) => s.weightKg);
  const birthYear = useOnboardingStore((s) => s.birthYear);
  const setGoal = useOnboardingStore((s) => s.setGoal);
  const setActivity = useOnboardingStore((s) => s.setActivityLevel);
  const setBody = useOnboardingStore((s) => s.setBody);

  const height = checkHeightCm(heightCm);
  const weight = checkWeightKg(weightKg);
  const birth = checkBirthYear(birthYear, new Date().getFullYear());
  const valid = height.ok && weight.ok && birth.ok;

  const allowed = useOnboardingStepAllowed(4);
  // Earlier answers missing (e.g. after a reload): start again at step 1.
  if (!allowed) return <Redirect href="/cycle-tracking" />;

  return (
    <OnboardingStep
      step={4}
      total={ONBOARDING_STEP_COUNT}
      title="Goal and body"
      nextDisabled={!valid}
      onBack={() => router.back()}
      onNext={() => router.push('/training-days')}
    >
      <Card className="gap-2">
        <Text variant="heading">Goal</Text>
        <View className="flex-row flex-wrap gap-2">
          {GOALS.map((g) => (
            <Chip
              key={g.id}
              label={g.label}
              selected={goal === g.id}
              onPress={() => setGoal(g.id)}
            />
          ))}
        </View>
      </Card>

      <Card className="gap-2">
        <Text variant="heading">Activity level</Text>
        <View className="flex-row flex-wrap gap-2">
          {ACTIVITY_LEVELS.map((a) => (
            <Chip
              key={a.id}
              label={a.label}
              selected={activity === a.id}
              onPress={() => setActivity(a.id)}
            />
          ))}
        </View>
      </Card>

      <Card className="gap-3">
        <Text variant="heading">Body (optional)</Text>
        <Text variant="caption" muted>
          Used to estimate calorie and protein targets.
        </Text>
        <Input
          label="Height (cm)"
          value={heightCm}
          onChangeText={(t) => setBody({ heightCm: t })}
          keyboardType="decimal-pad"
          error={errorOf(height)}
        />
        <Input
          label="Weight (kg)"
          value={weightKg}
          onChangeText={(t) => setBody({ weightKg: t })}
          keyboardType="decimal-pad"
          error={errorOf(weight)}
        />
        <Input
          label="Birth year"
          value={birthYear}
          onChangeText={(t) => setBody({ birthYear: t })}
          keyboardType="number-pad"
          maxLength={4}
          error={errorOf(birth)}
        />
      </Card>
    </OnboardingStep>
  );
}
