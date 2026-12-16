import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import {
  useActiveSession,
  useExerciseMap,
  useExercisePick,
  useLastSetsFor,
  useNow,
  useSaveSession,
  useTrainingPrefs,
  useWorkoutKeepAwake,
  useWorkoutStore,
  type ExerciseListItem,
} from '@/data';
import { alternativesFor, muscleLoad, type MuscleLoad } from '@/domain/training';
import {
  elapsedSeconds,
  formatClock,
  loadSets,
  restRemaining,
  summarize,
  targetRepsLow,
  type FinishPayload,
} from '@/domain/training/session';
import { Button, Card, Screen, Text } from '@/ui';
import { BodyHeatMap, MuscleLegend } from '@/ui/train/BodyHeatMap';
import { confirmAction } from '@/ui/train/confirm';
import { durationLabel } from '@/ui/train/labels';
import { RestTimerBar } from '@/ui/train/RestTimerBar';
import { SessionExerciseCard } from '@/ui/train/SessionExerciseCard';
import { Sheet } from '@/ui/train/Sheet';

function haptic() {
  if (Platform.OS === 'web') return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Haptics = require('expo-haptics') as typeof import('expo-haptics');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  } catch {
    // No haptics available.
  }
}

function loadFor(
  items: { slug: string; sets: number }[],
  exercises: Map<string, ExerciseListItem>,
): MuscleLoad {
  return muscleLoad(
    items.flatMap((item) => {
      const exercise = exercises.get(item.slug);
      return exercise ? [{ exercise, sets: item.sets }] : [];
    }),
  );
}

function HeatMapCard({ load, title }: { load: MuscleLoad; title: string }) {
  return (
    <Card className="gap-2" testID="session-heatmap">
      <Text variant="heading">{title}</Text>
      <View className="flex-row items-center gap-3">
        <BodyHeatMap load={load} scale={0.38} />
        <View className="flex-1">
          <MuscleLegend load={load} />
        </View>
      </View>
    </Card>
  );
}

function Summary({
  payload,
  exercises,
  onDone,
}: {
  payload: FinishPayload;
  exercises: Map<string, ExerciseListItem>;
  onDone: () => void;
}) {
  const summary = summarize(payload);
  const counts = new Map<string, number>();
  for (const s of payload.sets) counts.set(s.slug, (counts.get(s.slug) ?? 0) + 1);
  const load = loadFor(
    [...counts].map(([slug, sets]) => ({ slug, sets })),
    exercises,
  );
  const stats = [
    { label: 'Duration', value: durationLabel(summary.durationSeconds) },
    { label: 'Sets', value: String(summary.setCount) },
    { label: 'Volume', value: `${summary.volumeKg.toLocaleString()} kg` },
  ];
  return (
    <Screen scroll>
      <View testID="finish-summary" className="gap-1">
        <Text variant="caption" muted>
          Workout saved
        </Text>
        <Text variant="title">{payload.title}</Text>
      </View>
      <View className="flex-row gap-2">
        {stats.map((s) => (
          <Card key={s.label} className="flex-1 items-center gap-1">
            <Text variant="heading">{s.value}</Text>
            <Text variant="caption" muted>
              {s.label}
            </Text>
          </Card>
        ))}
      </View>
      <HeatMapCard load={load} title="Muscles worked" />
      <Button label="Done" onPress={onDone} />
    </Screen>
  );
}

export default function WorkoutSessionScreen() {
  const router = useRouter();
  const session = useActiveSession();
  useWorkoutKeepAwake(!!session);
  const store = useWorkoutStore();
  const exercises = useExerciseMap();
  const prefs = useTrainingPrefs();
  const save = useSaveSession();
  const pick = useExercisePick();
  const now = useNow(1000, !!session);
  const [summary, setSummary] = useState<FinishPayload | null>(null);
  const [swapKey, setSwapKey] = useState<string | null>(null);

  const slugs = useMemo(() => session?.exercises.map((e) => e.slug) ?? [], [session]);
  const prev = useLastSetsFor(slugs);

  // An exercise picked in the library (pick mode) is added here.
  const picked = pick.picked;
  const clearPick = pick.clear;
  const addExercise = store.addExercise;
  useEffect(() => {
    if (picked?.target !== 'session') return;
    addExercise({ slug: picked.slug });
    clearPick();
  }, [picked, addExercise, clearPick]);

  if (summary) {
    return <Summary payload={summary} exercises={exercises} onDone={() => router.back()} />;
  }

  if (!session) {
    return (
      <Screen>
        <Text variant="heading">No workout in progress</Text>
        <Button label="Back to Train" onPress={() => router.back()} />
      </Screen>
    );
  }

  const nameOf = (slug: string) => exercises.get(slug)?.name ?? slug.replace(/[_-]/g, ' ');
  const remaining = restRemaining(session, now);
  const load = loadFor(loadSets(session), exercises);
  const anyDone = session.exercises.some((e) => e.sets.some((s) => s.completed));

  const finish = async () => {
    const ok = await confirmAction({
      title: 'Finish workout?',
      message: anyDone ? undefined : 'No sets are ticked yet, so nothing will be logged.',
      confirmLabel: 'Finish',
    });
    if (!ok) return;
    const payload = store.finish();
    if (!payload) return;
    save.mutate(payload, {
      onSuccess: () => {
        setSummary(payload);
        store.discard();
      },
    });
  };

  const discard = async () => {
    const ok = await confirmAction({
      title: 'Discard workout?',
      message: 'Logged sets from this session will be lost.',
      confirmLabel: 'Discard',
      destructive: true,
    });
    if (!ok) return;
    store.discard();
    router.back();
  };

  const swapping = session.exercises.find((e) => e.key === swapKey) ?? null;
  const alternatives =
    swapping && prefs
      ? alternativesFor(
          swapping.slug,
          prefs.equipment,
          prefs.level,
          session.exercises.map((e) => e.slug),
        )
      : [];

  return (
    <View className="flex-1 bg-bg">
      <Screen scroll>
        <View className="flex-row items-center justify-between">
          <View>
            <Text variant="caption" muted>
              {session.title}
            </Text>
            <Text
              variant="display"
              accessibilityLabel={`Elapsed ${formatClock(elapsedSeconds(session, now))}`}
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {formatClock(elapsedSeconds(session, now))}
            </Text>
          </View>
          <Button label="Finish" onPress={() => void finish()} loading={save.isPending} />
        </View>
        {save.isError ? (
          <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
            Couldn&apos;t save: {save.error.message}. Your sets are kept; try again.
          </Text>
        ) : null}
        {remaining > 0 ? (
          <RestTimerBar
            remainingSeconds={remaining}
            onMinus={() => store.adjustRest(-15)}
            onPlus={() => store.adjustRest(15)}
            onSkip={store.skipRest}
          />
        ) : null}
        {session.exercises.map((exercise) => {
          const prevSets = prev.data?.[exercise.slug];
          return (
            <SessionExerciseCard
              key={exercise.key}
              exercise={exercise}
              name={nameOf(exercise.slug)}
              prev={prevSets}
              onUpdate={(index, patch) => store.updateSet(exercise.key, index, patch)}
              onToggle={(index) => {
                const p = prevSets?.[index] ?? prevSets?.[prevSets.length - 1];
                const fallback = {
                  weightKg: p?.weightKg ?? null,
                  reps: p?.reps ?? targetRepsLow(exercise.targetReps),
                };
                if (!exercise.sets[index]?.completed) haptic();
                store.toggleComplete(exercise.key, index, fallback);
              }}
              onAddSet={() => store.addSet(exercise.key)}
              onInfo={() =>
                router.push({ pathname: '/exercise/[slug]', params: { slug: exercise.slug } })
              }
              onSwap={() => setSwapKey(exercise.key)}
              onRemove={() => store.removeExercise(exercise.key)}
            />
          );
        })}
        <Button
          label="+ Add exercise"
          variant="ghost"
          onPress={() => {
            pick.request('session');
            router.push({ pathname: '/exercise', params: { pick: '1' } });
          }}
        />
        <HeatMapCard load={load} title={anyDone ? 'Worked so far' : 'Planned targets'} />
        <Pressable
          onPress={() => void discard()}
          accessibilityRole="button"
          accessibilityLabel="Discard workout"
          className="min-h-[44px] items-center justify-center"
        >
          <Text colorClassName="text-danger" className="font-semibold">
            Discard workout
          </Text>
        </Pressable>
      </Screen>
      <Sheet
        visible={swapping !== null}
        title={swapping ? `Swap ${nameOf(swapping.slug)}` : 'Swap'}
        onClose={() => setSwapKey(null)}
      >
        {alternatives.length === 0 ? (
          <Text muted>No similar exercises for your equipment and level.</Text>
        ) : (
          alternatives.map((slug) => (
            <Pressable
              key={slug}
              onPress={() => {
                if (swapping) store.replaceExercise(swapping.key, slug);
                setSwapKey(null);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Swap to ${nameOf(slug)}`}
              className="min-h-[48px] justify-center rounded-input bg-surface-2 px-3"
            >
              <Text>{nameOf(slug)}</Text>
            </Pressable>
          ))
        )}
      </Sheet>
    </View>
  );
}
