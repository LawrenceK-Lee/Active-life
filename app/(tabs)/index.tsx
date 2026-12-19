import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import {
  mondayOf,
  todayIso,
  useCycleEnabled,
  useCycleSnapshot,
  useDayLog,
  useProfile,
  useWeekPlan,
} from '@/data';
import { greeting, longDateLabel } from '@/domain/greeting';
import { suggestForDate } from '@/domain/training';
import { Chip, Screen, Text } from '@/ui';
import { PartnerCycleCard } from '@/ui/partner/PartnerCycleCard';
import { TodayCycleLogSheet } from '@/ui/today/TodayCycleLogSheet';
import { TodayMealsCard } from '@/ui/today/TodayMealsCard';
import { TodayPhaseCard } from '@/ui/today/TodayPhaseCard';
import { TodayWorkoutCard } from '@/ui/today/TodayWorkoutCard';
import { useStartWorkout } from '@/ui/train/useStartWorkout';

/** Mounted only with cycle tracking on (SPEC §9a). */
function PhaseSection() {
  const router = useRouter();
  const { snapshot, isPending } = useCycleSnapshot();
  if (isPending) return null;
  return <TodayPhaseCard snapshot={snapshot} onPress={() => router.push('/cycle')} />;
}

function WorkoutSection({ today }: { today: string }) {
  const { plan } = useWeekPlan(mondayOf(today));
  const log = useDayLog(today, today);
  if (!plan) return null;
  return (
    <TodayWorkoutCard
      day={suggestForDate(plan, today)}
      log={log.data?.find((e) => e.date === today)}
      programName={plan.program?.name}
    />
  );
}

// Settings is reached from the header-right button set in app/(tabs)/_layout.tsx.
export default function TodayScreen() {
  const router = useRouter();
  const today = todayIso();
  const cycleEnabled = useCycleEnabled();
  const { data: profile } = useProfile();
  const onStart = useStartWorkout();
  const [logOpen, setLogOpen] = useState(false);

  return (
    <Screen scroll>
      <View className="gap-0.5">
        <Text variant="caption" muted>
          {longDateLabel(today)}
        </Text>
        <Text variant="title">{greeting(new Date().getHours(), profile?.username)}</Text>
      </View>
      {cycleEnabled ? <PhaseSection /> : null}
      <WorkoutSection today={today} />
      <TodayMealsCard today={today} />
      <View className="gap-1.5">
        <Text variant="caption" muted className="font-semibold">
          Quick log
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {cycleEnabled ? (
            <Chip
              testID="quick-log-cycle"
              label="Log period/symptoms"
              onPress={() => setLogOpen(true)}
            />
          ) : null}
          <Chip
            testID="quick-log-workout"
            label="Start empty workout"
            onPress={() =>
              onStart({ source: 'empty', title: 'Workout', date: today, exercises: [] })
            }
          />
          <Chip testID="quick-log-meal" label="Add meal" onPress={() => router.push('/eat')} />
        </View>
      </View>
      <PartnerCycleCard />
      {cycleEnabled && logOpen ? (
        <TodayCycleLogSheet date={today} today={today} onClose={() => setLogOpen(false)} />
      ) : null}
    </Screen>
  );
}
