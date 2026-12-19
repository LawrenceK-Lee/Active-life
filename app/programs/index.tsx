import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useTrainingPrefs } from '@/data';
import { PROGRAM_LEVELS, PROGRAMS, type ProgramLevel } from '@/domain/training';
import { Chip, Screen, Text } from '@/ui';
import { ProgramCard } from '@/ui/train/ProgramCard';
import { PROGRAM_LEVEL_LABELS } from '@/ui/train/labels';

type Filter = 'all' | ProgramLevel | 'pilates';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...PROGRAM_LEVELS.map((level) => ({ value: level, label: PROGRAM_LEVEL_LABELS[level] })),
  { value: 'pilates', label: 'Pilates' },
];

/** Premade programs grouped by level, with level / Pilates filter chips. */
export default function ProgramsScreen() {
  const router = useRouter();
  const prefs = useTrainingPrefs();
  const [filter, setFilter] = useState<Filter>('all');
  const activeId = prefs?.activeProgram?.id ?? null;

  const visible = PROGRAMS.filter((p) =>
    filter === 'all' ? true : filter === 'pilates' ? p.goal === 'pilates' : p.level === filter,
  );
  const groups = PROGRAM_LEVELS.map((level) => ({
    level,
    programs: visible.filter((p) => p.level === level),
  })).filter((group) => group.programs.length > 0);

  return (
    <View className="flex-1 bg-bg">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2 px-4 py-3"
        className="grow-0"
        accessibilityLabel="Filter programs"
      >
        {FILTERS.map((f) => (
          <Chip
            key={f.value}
            label={f.label}
            selected={filter === f.value}
            onPress={() => setFilter(f.value)}
          />
        ))}
      </ScrollView>
      <Screen scroll>
        {groups.map((group) => (
          <View key={group.level} className="gap-2" testID={`programs-${group.level}`}>
            <Text variant="heading">{PROGRAM_LEVEL_LABELS[group.level]}</Text>
            {group.programs.map((program) => (
              <ProgramCard
                key={program.id}
                program={program}
                active={program.id === activeId}
                onPress={() =>
                  router.push({ pathname: '/programs/[id]', params: { id: program.id } })
                }
              />
            ))}
          </View>
        ))}
      </Screen>
    </View>
  );
}
