import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import {
  mondayOf,
  todayLocalIso,
  useActiveSession,
  useDeleteRoutine,
  useExerciseMap,
  useExercisePick,
  useRoutine,
  useSaveRoutine,
  useSession,
  useWeekPlan,
  useWorkoutStore,
  type RoutineExerciseInput,
  type RoutineInput,
} from '@/data';
import { suggestForDate } from '@/domain/training';
import {
  DEFAULT_HOLD_SECONDS,
  startInputFromRoutine,
  targetRepsLow,
  targetSecondsFrom,
} from '@/domain/training/session';
import { useTheme } from '@/theme';
import { Button, Card, Input, LoadingScreen, Screen, Text } from '@/ui';
import { confirmAction } from '@/ui/train/confirm';
import { useWithWarmup } from '@/ui/train/useStartWorkout';

/** `timed`: started with a target time (kept while the field is being edited). */
type Draft = RoutineExerciseInput & { key: number; timed: boolean };

const NEW_EXERCISE = { targetSets: 3, targetReps: 10, restSeconds: 90, targetSeconds: null };
const NEW_TIMED_EXERCISE = {
  targetSets: 3,
  targetReps: null,
  restSeconds: 60,
  targetSeconds: DEFAULT_HOLD_SECONDS,
};

function parseIntOrNull(text: string): number | null {
  const value = parseInt(text, 10);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const { colors } = useTheme();
  return (
    <View className="min-w-0 flex-1 gap-1">
      <Text variant="caption" muted>
        {label}
      </Text>
      <TextInput
        value={value === null ? '' : String(value)}
        onChangeText={(t) => onChange(parseIntOrNull(t))}
        keyboardType="number-pad"
        placeholder="—"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label}
        selectTextOnFocus
        className="min-h-[44px] w-full min-w-0 rounded-input bg-surface-2 px-2 text-center text-body text-text"
      />
    </View>
  );
}

function IconButton({
  label,
  glyph,
  onPress,
  disabled,
  danger,
}: {
  label: string;
  glyph: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      className={`min-h-[44px] min-w-[44px] items-center justify-center ${disabled ? 'opacity-30' : ''}`}
    >
      <Text className="font-semibold" colorClassName={danger ? 'text-danger' : 'text-primary'}>
        {glyph}
      </Text>
    </Pressable>
  );
}

type Initial = Omit<RoutineInput, 'id'>;

const EMPTY: Initial = { name: '', source: 'custom', dayLabel: null, exercises: [] };

export default function RoutineEditorScreen() {
  const { id, fromDate } = useLocalSearchParams<{ id: string; fromDate?: string }>();
  const isNew = id === 'new';
  const existing = useRoutine(isNew ? undefined : id);
  const week = useWeekPlan(mondayOf(fromDate ?? todayLocalIso()));

  if (!isNew) {
    if (existing.isPending) return <LoadingScreen />;
    if (!existing.data) {
      return (
        <Screen>
          <Text muted>
            {existing.isError ? "Couldn't load this routine." : 'Routine not found.'}
          </Text>
        </Screen>
      );
    }
    return <Editor key={id} id={id} initial={existing.data} />;
  }
  if (fromDate) {
    // "Save as routine" from a suggested day.
    if (!week.plan) return <LoadingScreen />;
    const day = suggestForDate(week.plan, fromDate);
    const initial: Initial = day
      ? {
          name: day.title,
          source: 'suggested',
          dayLabel: day.title,
          exercises: day.exercises.map((e) => ({
            slug: e.slug,
            targetSets: e.sets,
            targetReps: targetRepsLow(e.reps),
            restSeconds: e.restSeconds,
            targetSeconds: e.targetSeconds ?? targetSecondsFrom(e.reps),
          })),
        }
      : EMPTY;
    return <Editor key={`new-${fromDate}`} id={null} initial={initial} />;
  }
  return <Editor key="new" id={null} initial={EMPTY} />;
}

function Editor({ id, initial }: { id: string | null; initial: Initial }) {
  const router = useRouter();
  const isNew = id === null;
  const { session: auth } = useSession();
  const exercises = useExerciseMap();
  const save = useSaveRoutine();
  const remove = useDeleteRoutine();
  const pick = useExercisePick();
  const active = useActiveSession();
  const start = useWorkoutStore((s) => s.start);
  const withWarmup = useWithWarmup();

  const [name, setName] = useState(initial.name);
  const [items, setItems] = useState<Draft[]>(() =>
    initial.exercises.map((e, i) => ({ ...e, key: i, timed: e.targetSeconds !== null })),
  );
  const [saved, setSaved] = useState(false);
  const nextKey = useRef(initial.exercises.length);
  const { source, dayLabel } = initial;

  // An exercise picked in the library is appended.
  const picked = pick.picked;
  const clearPick = pick.clear;
  useEffect(() => {
    if (picked?.target !== 'routine') return;
    const timed = exercises.get(picked.slug)?.measure === 'time';
    setItems((list) => [
      ...list,
      {
        slug: picked.slug,
        ...(timed ? NEW_TIMED_EXERCISE : NEW_EXERCISE),
        key: nextKey.current++,
        timed,
      },
    ]);
    setSaved(false);
    clearPick();
  }, [picked, clearPick, exercises]);

  const edit = (fn: (list: Draft[]) => Draft[]) => {
    setItems(fn);
    setSaved(false);
  };
  const update = (key: number, patch: Partial<RoutineExerciseInput>) =>
    edit((list) => list.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  const move = (index: number, delta: number) =>
    edit((list) => {
      const target = index + delta;
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const input = () => ({
    id: id ?? undefined,
    name,
    source,
    dayLabel,
    exercises: items.map(({ key: _key, timed: _timed, ...e }) => e),
  });

  const onSave = () =>
    save.mutate(input(), {
      onSuccess: (routineId) => {
        setSaved(true);
        if (isNew) router.replace({ pathname: '/routines/[id]', params: { id: routineId } });
      },
    });

  const onStart = async () => {
    if (!auth) return;
    if (active) {
      const ok = await confirmAction({
        title: 'A workout is in progress',
        message: 'Starting this routine discards the current workout.',
        confirmLabel: 'Start anyway',
        destructive: true,
      });
      if (!ok) return;
    }
    const data = input();
    save.mutate(data, {
      onSuccess: (routineId) => {
        start(
          withWarmup(
            startInputFromRoutine(
              { ...data, id: routineId, name: data.name.trim() },
              todayLocalIso(),
            ),
          ),
          auth.user.id,
        );
        router.replace('/workout/session');
      },
    });
  };

  const onDelete = async () => {
    const ok = await confirmAction({
      title: 'Delete routine?',
      message: `"${name}" will be removed. Past workouts stay in History.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok || !id) return;
    remove.mutate(id, { onSuccess: () => router.back() });
  };

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: isNew ? 'New routine' : 'Edit routine' }} />
      <Input
        label="Name"
        value={name}
        onChangeText={(t) => (setName(t), setSaved(false))}
        maxLength={80}
        placeholder="e.g. Push day"
      />
      {items.length === 0 ? <Text muted>No exercises yet. Add some from the library.</Text> : null}
      {items.map((item, index) => {
        const label = exercises.get(item.slug)?.name ?? item.slug;
        const timed = item.timed || exercises.get(item.slug)?.measure === 'time';
        return (
          <Card key={item.key} className="gap-2" testID={`routine-item-${index}`}>
            <View className="flex-row items-center">
              <Text variant="heading" className="flex-1" numberOfLines={2}>
                {index + 1}. {label}
              </Text>
              <IconButton
                label={`Move ${label} up`}
                glyph="↑"
                onPress={() => move(index, -1)}
                disabled={index === 0}
              />
              <IconButton
                label={`Move ${label} down`}
                glyph="↓"
                onPress={() => move(index, 1)}
                disabled={index === items.length - 1}
              />
              <IconButton
                label={`Remove ${label}`}
                glyph="✕"
                danger
                onPress={() => edit((list) => list.filter((e) => e.key !== item.key))}
              />
            </View>
            <View className="flex-row gap-2">
              <Field
                label="Sets"
                value={item.targetSets}
                onChange={(v) => update(item.key, { targetSets: v })}
              />
              {timed ? (
                <Field
                  label="Time (s)"
                  value={item.targetSeconds}
                  onChange={(v) => update(item.key, { targetSeconds: v })}
                />
              ) : (
                <Field
                  label="Reps"
                  value={item.targetReps}
                  onChange={(v) => update(item.key, { targetReps: v })}
                />
              )}
              <Field
                label="Rest (s)"
                value={item.restSeconds}
                onChange={(v) => update(item.key, { restSeconds: v })}
              />
            </View>
          </Card>
        );
      })}
      <Button
        label="+ Add exercise"
        variant="ghost"
        onPress={() => {
          pick.request('routine');
          router.push({ pathname: '/exercise', params: { pick: '1' } });
        }}
      />
      {save.isError ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {save.error.message}
        </Text>
      ) : null}
      {saved ? (
        <Text variant="caption" colorClassName="text-success" accessibilityLiveRegion="polite">
          Saved.
        </Text>
      ) : null}
      <Button
        label="Save routine"
        onPress={onSave}
        loading={save.isPending}
        disabled={!name.trim()}
      />
      <Button
        label="Start"
        variant="ghost"
        onPress={() => void onStart()}
        disabled={!name.trim() || items.length === 0 || save.isPending}
      />
      {!isNew ? (
        <Pressable
          onPress={() => void onDelete()}
          accessibilityRole="button"
          accessibilityLabel="Delete routine"
          className="min-h-[44px] items-center justify-center"
        >
          <Text colorClassName="text-danger" className="font-semibold">
            Delete routine
          </Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}
