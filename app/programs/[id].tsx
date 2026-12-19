import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import {
  todayLocalIso,
  useExerciseMap,
  useSaveProgramRoutines,
  useSetActiveProgram,
  useTrainingPrefs,
  type ExerciseListItem,
} from '@/data';
import {
  muscleLoad,
  programById,
  programTargetLabel,
  programWeekdays,
  type Program,
  type ProgramDay,
} from '@/domain/training';
import { Button, Card, Screen, Text } from '@/ui';
import { BodyHeatMap } from '@/ui/train/BodyHeatMap';
import { confirmAction } from '@/ui/train/confirm';
import { Pill, programMeta } from '@/ui/train/ProgramCard';
import { PROGRAM_LEVEL_LABELS } from '@/ui/train/labels';

function DayCard({
  day,
  index,
  exercises,
}: {
  day: ProgramDay;
  index: number;
  exercises: Map<string, ExerciseListItem>;
}) {
  const load = muscleLoad(
    day.exercises.flatMap((e) => {
      const exercise = exercises.get(e.slug);
      return exercise ? [{ exercise, sets: e.sets }] : [];
    }),
  );
  return (
    <Card className="gap-2" testID={`program-day-${index}`}>
      <Text variant="caption" muted>
        Day {index + 1}
      </Text>
      <Text variant="heading">{day.title}</Text>
      <View className="flex-row gap-3">
        <View className="flex-1 gap-1.5">
          {day.exercises.map((e, i) => (
            <View key={`${e.slug}-${i}`} className="gap-0.5">
              <Text>{exercises.get(e.slug)?.name ?? e.slug.replace(/[_-]/g, ' ')}</Text>
              <Text variant="caption" muted>
                {programTargetLabel(e)}
                {e.note ? ` · ${e.note}` : ''}
              </Text>
            </View>
          ))}
        </View>
        <View accessibilityLabel={`Muscles worked on ${day.title}`}>
          <BodyHeatMap load={load} scale={0.22} showLabels={false} />
        </View>
      </View>
    </Card>
  );
}

function ProgramDetail({ program }: { program: Program }) {
  const prefs = useTrainingPrefs();
  const exercises = useExerciseMap();
  const active = useSetActiveProgram();
  const saveRoutines = useSaveProgramRoutines();
  const isActive = prefs?.activeProgram?.id === program.id;
  const userDays = prefs?.daysPerWeek ?? 0;

  const start = async () => {
    const current = prefs?.activeProgram;
    if (current && current.id !== program.id) {
      const ok = await confirmAction({
        title: 'Switch program?',
        message: `Your week will follow ${program.name} instead of ${current.name}.`,
        confirmLabel: 'Switch',
      });
      if (!ok) return;
    }
    active.start(program, todayLocalIso());
  };

  return (
    <Screen scroll>
      <Stack.Screen options={{ title: program.name }} />
      <View className="gap-2">
        <Text variant="title">{program.name}</Text>
        <View className="flex-row flex-wrap gap-2">
          <Pill label={PROGRAM_LEVEL_LABELS[program.level]} />
          {isActive ? <Pill label="Active" accent /> : null}
        </View>
        <Text variant="caption" muted>
          {programMeta(program)}
        </Text>
        <Text>{program.description}</Text>
        <Text variant="caption" testID="program-schedule">
          Training days: {programWeekdays(program).join(', ')}
        </Text>
        {userDays > 0 && userDays !== program.daysPerWeek ? (
          <Text variant="caption" muted testID="program-days-note">
            While this program is active it replaces your usual {userDays} training{' '}
            {userDays === 1 ? 'day' : 'days'}.
          </Text>
        ) : null}
      </View>
      {program.days.map((day, i) => (
        <DayCard key={day.title} day={day} index={i} exercises={exercises} />
      ))}
      {active.isError ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          Couldn&apos;t update your program. Please try again.
        </Text>
      ) : null}
      {isActive ? (
        <>
          <Text
            variant="caption"
            colorClassName="text-success"
            accessibilityLiveRegion="polite"
            testID="program-active-note"
          >
            Your week follows this program. Today and Train show its next day.
          </Text>
          <Button
            label="Stop this program"
            variant="ghost"
            onPress={() => active.stop()}
            loading={active.isPending}
          />
        </>
      ) : (
        <Button
          label="Start this program"
          onPress={() => void start()}
          loading={active.isPending}
          disabled={!prefs}
        />
      )}
      <Button
        label="Save days as routines"
        variant="ghost"
        onPress={() => saveRoutines.mutate(program)}
        loading={saveRoutines.isPending}
        disabled={saveRoutines.isSuccess}
      />
      {saveRoutines.isSuccess ? (
        <Text variant="caption" colorClassName="text-success" accessibilityLiveRegion="polite">
          Saved {saveRoutines.data.length} routines to My routines.
        </Text>
      ) : null}
      {saveRoutines.isError ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          Couldn&apos;t save the routines: {saveRoutines.error.message}
        </Text>
      ) : null}
    </Screen>
  );
}

export default function ProgramDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const program = programById(id);
  if (!program) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Program' }} />
        <Text muted>Program not found.</Text>
      </Screen>
    );
  }
  return <ProgramDetail key={program.id} program={program} />;
}
