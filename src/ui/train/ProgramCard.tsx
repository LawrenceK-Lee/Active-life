import { Pressable, View } from 'react-native';

import type { Program } from '@/domain/training';

import { Text } from '../Text';
import { PROGRAM_EQUIPMENT_LABELS, PROGRAM_LEVEL_LABELS } from './labels';

/** "3 days/week · 30 min · Bodyweight". */
export function programMeta(program: Program): string {
  return `${program.daysPerWeek} days/week · ${program.minutesPerSession} min · ${PROGRAM_EQUIPMENT_LABELS[program.equipment]}`;
}

export function Pill({ label, accent }: { label: string; accent?: boolean }) {
  return (
    <View className={`rounded-pill px-2.5 py-1 ${accent ? 'bg-accent' : 'bg-surface-2'}`}>
      <Text variant="caption" colorClassName={accent ? 'text-accent-contrast' : 'text-text'}>
        {label}
      </Text>
    </View>
  );
}

export interface ProgramCardProps {
  program: Program;
  active: boolean;
  onPress: () => void;
}

/** A program in the list: name, level chip, days/week, minutes, equipment, one-line description. */
export function ProgramCard({ program, active, onPress }: ProgramCardProps) {
  const meta = programMeta(program);
  return (
    <Pressable
      onPress={onPress}
      testID={`program-${program.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${program.name}, ${PROGRAM_LEVEL_LABELS[program.level]}, ${meta}${active ? ', active' : ''}. ${program.description}`}
      className="gap-2 rounded-card border border-border bg-surface px-[14px] py-3 active:opacity-80"
    >
      <View className="flex-row items-center gap-2">
        <Text className="flex-1 font-semibold">{program.name}</Text>
        {active ? <Pill label="Active" accent /> : null}
        <Pill label={PROGRAM_LEVEL_LABELS[program.level]} />
      </View>
      <Text variant="caption" muted>
        {meta}
      </Text>
      <Text variant="caption">{program.description}</Text>
    </Pressable>
  );
}
