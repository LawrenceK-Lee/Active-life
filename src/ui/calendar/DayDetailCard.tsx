import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import {
  recipeToLite,
  useMealPlansRange,
  usePhaseFor,
  useRecipes,
  useSessionHistory,
  type CycleDay,
  type DayLogEntry,
} from '@/data';
import {
  cycleDayOn,
  cycleLine,
  mealsLine,
  shortDayHeading,
  workoutLine,
} from '@/domain/calendarDays';
import { PHASE_INFO } from '@/domain/cycle';
import { rowsTotals } from '@/domain/nutrition';

import { Card } from '../Card';
import { Text } from '../Text';
import { MOOD_OPTIONS, SYMPTOM_OPTIONS } from '../cycle/options';

type Dot = 'primary' | 'accent' | 'muted';
const DOT_CLASS: Record<Dot, string> = {
  primary: 'bg-primary',
  accent: 'bg-accent',
  muted: 'bg-text-muted',
};

function DetailRow({
  dot,
  label,
  testID,
  onPress,
}: {
  dot: Dot;
  label: string;
  testID: string;
  onPress?: () => void;
}) {
  const body = (
    <>
      <View className={`h-2 w-2 rounded-pill ${DOT_CLASS[dot]}`} />
      <Text className="flex-1">{label}</Text>
      {onPress ? (
        <Text variant="heading" muted>
          ›
        </Text>
      ) : null}
    </>
  );
  if (!onPress) {
    return (
      <View testID={testID} className="min-h-[36px] flex-row items-center gap-2.5">
        {body}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[44px] flex-row items-center gap-2.5 active:opacity-70"
    >
      {body}
    </Pressable>
  );
}

const LABELS = new Map([...SYMPTOM_OPTIONS, ...MOOD_OPTIONS].map((o) => [o.id, o.label]));

export interface DayDetailCardProps {
  date: string;
  today: string;
  entry: DayLogEntry | undefined;
  /** The user's cycle days; null when cycle tracking is off (no cycle row at all). */
  cycleDays: readonly CycleDay[] | null;
}

/** The selected calendar day (mockup 8): workouts, meals and (cycle on) the cycle row. */
export function DayDetailCard({ date, today, entry, cycleDays }: DayDetailCardProps) {
  const router = useRouter();
  const history = useSessionHistory();
  const phaseFor = usePhaseFor();
  const hasPlan = !!entry && (entry.planFinalised || entry.planKcal != null);
  const plans = useMealPlansRange(date, date);
  const recipes = useRecipes({ owner: 'both' });
  const recipesById = useMemo(
    () => new Map((recipes.data ?? []).map((r) => [r.id, recipeToLite(r)])),
    [recipes.data],
  );

  const sessions = (history.data ?? []).filter((s) => s.date === date);
  const workoutRows =
    entry && entry.workoutCount > 0
      ? sessions.length > 0
        ? sessions.map((s) => ({
            key: s.id,
            label: workoutLine(s.title, Math.round(s.durationSeconds / 60), s.setCount),
            onPress: () => router.push({ pathname: '/workout/[id]', params: { id: s.id } }),
          }))
        : [
            {
              key: 'all',
              label: workoutLine(
                entry.workoutCount > 1 ? `${entry.workoutCount} workouts` : 'Workout',
                entry.workoutMinutes,
                entry.totalSets,
              ),
              onPress: undefined,
            },
          ]
      : [];

  const dayPlan = plans.data?.find((d) => d.date === date);
  const protein =
    hasPlan && dayPlan && recipes.data ? rowsTotals(dayPlan.items, recipesById).protein_g : null;
  const meals = hasPlan ? mealsLine(entry!.planFinalised, entry!.planKcal, protein) : null;

  let cycle: string | null = null;
  if (cycleDays) {
    const logged = cycleDays.find((d) => d.date === date);
    const phase = phaseFor ? phaseFor(date) : null;
    cycle = cycleLine({
      phaseLabel: phase ? PHASE_INFO[phase].label : null,
      cycleDay: phase ? cycleDayOn(cycleDays, date, today) : null,
      flow: logged?.flow ?? null,
      extras: [...(logged?.symptoms ?? []), ...(logged?.moods ?? [])].map(
        (id) => LABELS.get(id) ?? id,
      ),
    });
  }

  const empty = workoutRows.length === 0 && !meals && !cycle;

  return (
    <Card className="gap-1" testID="day-detail">
      <Text variant="heading">{shortDayHeading(date)}</Text>
      {empty ? (
        <Text variant="caption" muted testID="day-detail-empty">
          Nothing logged
        </Text>
      ) : null}
      {workoutRows.map((w) => (
        <DetailRow
          key={w.key}
          dot="primary"
          label={w.label}
          testID={`day-detail-workout-${w.key}`}
          onPress={w.onPress}
        />
      ))}
      {meals ? (
        <DetailRow
          dot="accent"
          label={meals}
          testID="day-detail-meals"
          onPress={() => router.push({ pathname: '/eat', params: { date } })}
        />
      ) : null}
      {cycle ? <DetailRow dot="muted" label={cycle} testID="day-detail-cycle" /> : null}
    </Card>
  );
}
