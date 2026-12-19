import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  mondayOf,
  todayLocalIso,
  useActiveSession,
  useExerciseMap,
  useFinishedDates,
  useNow,
  useWeekPlan,
  type TrainingPrefs,
} from '@/data';
import { PHASE_INFO } from '@/domain/cycle';
import { addDays } from '@/domain/dates';
import { suggestForDate, type PlannedDay, type WeekPlan } from '@/domain/training';
import {
  elapsedSeconds,
  estimateMinutes,
  formatClock,
  startInputFromPlan,
  type StartInput,
} from '@/domain/training/session';
import { Button, Card, LoadingScreen, Screen, Text } from '@/ui';
import { ListRow } from '@/ui/train/ListRow';
import {
  EQUIPMENT_TIER_LABELS,
  INTENSITY_LABELS,
  LEVEL_LABELS,
  shortDate,
  weekdayShort,
} from '@/ui/train/labels';
import { TrainingSettingsSheet } from '@/ui/train/TrainingSettingsSheet';
import { useStartWorkout } from '@/ui/train/useStartWorkout';

function ResumeBar() {
  const router = useRouter();
  const session = useActiveSession();
  const now = useNow(1000, !!session);
  if (!session) return null;
  return (
    <Pressable
      onPress={() => router.push('/workout/session')}
      accessibilityRole="button"
      accessibilityLabel={`Resume workout ${session.title}, ${formatClock(elapsedSeconds(session, now))} elapsed`}
      className="min-h-[52px] flex-row items-center justify-between rounded-card bg-primary px-4 py-3 active:opacity-80"
    >
      <View>
        <Text variant="caption" colorClassName="text-primary-contrast">
          Workout in progress · {session.title}
        </Text>
        <Text className="font-semibold" colorClassName="text-primary-contrast">
          {formatClock(elapsedSeconds(session, now))}
        </Text>
      </View>
      <Text className="font-semibold" colorClassName="text-primary-contrast">
        Resume ›
      </Text>
    </Pressable>
  );
}

function TodayCard({
  day,
  plan,
  today,
  onStart,
}: {
  day: PlannedDay | null;
  plan: WeekPlan;
  today: string;
  onStart: (input: StartInput) => void;
}) {
  const router = useRouter();
  if (!day) {
    const next = plan.days.find((d) => d.date > today);
    return (
      <Card className="gap-2" testID="today-card">
        <Text variant="heading">Rest day</Text>
        <Text variant="caption" muted>
          {next
            ? `Next up: ${shortDate(next.date)} · ${next.title}`
            : 'No more sessions this week.'}
        </Text>
        <Button
          label="Start an empty workout"
          variant="ghost"
          onPress={() => onStart({ source: 'empty', title: 'Workout', date: today, exercises: [] })}
        />
      </Card>
    );
  }
  const minutes = estimateMinutes(day.exercises, day.finisher?.minutes ?? 0);
  return (
    <Card className="gap-3" testID="today-card">
      <View className="gap-1">
        <Text variant="caption" muted>
          Today · {shortDate(day.date)}
        </Text>
        <Text variant="title">{day.title}</Text>
      </View>
      <View className="flex-row flex-wrap gap-2">
        <View className="rounded-pill bg-surface-2 px-3 py-1.5">
          <Text variant="caption">{INTENSITY_LABELS[day.intensity]}</Text>
        </View>
        {day.phase ? (
          <View className="rounded-pill bg-accent px-3 py-1.5">
            <Text variant="caption" colorClassName="text-accent-contrast">
              {PHASE_INFO[day.phase].label} phase
            </Text>
          </View>
        ) : null}
      </View>
      <Text muted>
        {day.exercises.length} exercises · ~{minutes} min
      </Text>
      {day.tips.map((tip) => (
        <Text key={tip} variant="caption" muted>
          {tip}
        </Text>
      ))}
      {day.finisher ? (
        <Text variant="caption" muted>
          Finisher: {day.finisher.minutes} min · {day.finisher.note}
        </Text>
      ) : null}
      <Button label="Start workout" onPress={() => onStart(startInputFromPlan(day))} />
      <Button
        label="Save as routine"
        variant="ghost"
        onPress={() =>
          router.push({ pathname: '/routines/[id]', params: { id: 'new', fromDate: day.date } })
        }
      />
    </Card>
  );
}

function WeekList({ plan, today, done }: { plan: WeekPlan; today: string; done: Set<string> }) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(plan.weekStart, i));
  return (
    <Card className="gap-0 py-1" testID="week-list">
      {dates.map((date, i) => {
        const day = suggestForDate(plan, date);
        const finished = done.has(date);
        const isToday = date === today;
        return (
          <View
            key={date}
            accessible
            accessibilityLabel={`${shortDate(date)}: ${day ? day.title : 'Rest'}${finished ? ', done' : ''}${isToday ? ', today' : ''}`}
            className={`min-h-[44px] flex-row items-center gap-3 py-2 ${i > 0 ? 'border-t border-border' : ''}`}
          >
            <View className="w-12">
              <Text
                variant="caption"
                className="font-semibold"
                colorClassName={isToday ? 'text-primary' : 'text-text'}
              >
                {weekdayShort(date)}
              </Text>
              <Text variant="caption" muted>
                {Number(date.slice(8))}
              </Text>
            </View>
            <Text className="flex-1" muted={!day}>
              {day ? day.title : 'Rest'}
            </Text>
            {finished ? (
              <Text className="font-bold" colorClassName="text-success">
                ✓
              </Text>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}

function prefsSummary(prefs: TrainingPrefs): string {
  const days = prefs.daysPerWeek === 0 ? 'Own workouts' : `${prefs.daysPerWeek} days/week`;
  return `${days} · ${LEVEL_LABELS[prefs.level]} · ${EQUIPMENT_TIER_LABELS[prefs.equipment]}`;
}

export default function TrainScreen() {
  const router = useRouter();
  const today = todayLocalIso();
  const weekStart = mondayOf(today);
  const { plan, prefs } = useWeekPlan(weekStart);
  const done = useFinishedDates(weekStart, addDays(weekStart, 6));
  const onStart = useStartWorkout();
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Warm the exercise cache for names in the session and library.
  useExerciseMap();

  if (!prefs || !plan) return <LoadingScreen />;

  const day = suggestForDate(plan, today);

  return (
    <Screen scroll>
      <ResumeBar />
      {prefs.daysPerWeek === 0 && !plan.program ? (
        <Card className="gap-3" testID="own-workouts">
          <Text variant="heading">Pick your own workouts</Text>
          <Text variant="caption" muted>
            Build routines from the exercise library, or start an empty workout and add as you go.
          </Text>
          <Button label="My routines" onPress={() => router.push('/routines')} />
          <Button
            label="Exercise library"
            variant="ghost"
            onPress={() => router.push('/exercise')}
          />
          <Button
            label="Start an empty workout"
            variant="ghost"
            onPress={() =>
              onStart({ source: 'empty', title: 'Workout', date: today, exercises: [] })
            }
          />
        </Card>
      ) : (
        <>
          <View className="gap-0.5">
            <Text variant="title">This week</Text>
            {plan.program ? (
              <Text variant="caption" muted testID="week-program">
                Program: {plan.program.name}
              </Text>
            ) : null}
          </View>
          <TodayCard day={day} plan={plan} today={today} onStart={onStart} />
          <WeekList plan={plan} today={today} done={done.data ?? new Set()} />
        </>
      )}
      <Pressable
        onPress={() => setSettingsOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Training settings: ${prefsSummary(prefs)}`}
        className="min-h-[44px] flex-row items-center justify-between px-1"
      >
        <Text variant="caption" className="font-semibold" colorClassName="text-primary">
          Training settings
        </Text>
        <Text variant="caption" muted>
          {prefsSummary(prefs)} ›
        </Text>
      </Pressable>
      <ListRow
        testID="programs-row"
        title="Programs"
        subtitle={
          prefs.activeProgram
            ? `Following ${prefs.activeProgram.name}`
            : 'Premade plans for every stage, incl. Pilates'
        }
        onPress={() => router.push('/programs')}
      />
      <ListRow
        title="My routines"
        subtitle="Build and start your own workouts"
        onPress={() => router.push('/routines')}
      />
      <ListRow
        title="Exercise library"
        subtitle="Search every exercise"
        onPress={() => router.push('/exercise')}
      />
      <ListRow
        title="History"
        subtitle="Finished workouts"
        onPress={() => router.push('/workout/history')}
      />
      {settingsOpen ? (
        <TrainingSettingsSheet visible prefs={prefs} onClose={() => setSettingsOpen(false)} />
      ) : null}
    </Screen>
  );
}
