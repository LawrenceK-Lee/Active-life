import { View } from 'react-native';

import type { MacroSet } from '@/domain/nutrition';

import { Card } from '../Card';
import { Text } from '../Text';
import { formatInt } from './format';

export interface DayProgressCardProps {
  totals: MacroSet;
  targets: MacroSet;
  /** Fe is shown only with cycle tracking on; carbs otherwise. */
  showIron: boolean;
}

/** "1,240 / 1,950 kcal" with a bar, plus protein and iron (or carbs). Eaten + planned. */
export function DayProgressCard({ totals, targets, showIron }: DayProgressCardProps) {
  const pct = targets.kcal > 0 ? Math.min(100, Math.round((totals.kcal / targets.kcal) * 100)) : 0;
  const second = showIron
    ? `Fe ${Math.round(totals.iron_mg)}/${Math.round(targets.iron_mg)}`
    : `C ${Math.round(totals.carbs_g)}/${Math.round(targets.carbs_g)}`;
  return (
    <Card className="gap-1.5 px-[14px] py-2.5" testID="day-progress">
      <View className="flex-row items-center justify-between">
        <Text variant="caption">
          {formatInt(totals.kcal)} / {formatInt(targets.kcal)} kcal
        </Text>
        <Text variant="caption" muted>
          P {Math.round(totals.protein_g)}/{Math.round(targets.protein_g)} · {second}
        </Text>
      </View>
      <View
        className="h-2 overflow-hidden rounded-[4px] bg-surface-2"
        accessibilityRole="progressbar"
        accessibilityLabel="Calories planned and eaten"
        accessibilityValue={{ min: 0, max: 100, now: pct }}
      >
        <View className="h-full bg-primary" style={{ width: `${pct}%` }} />
      </View>
    </Card>
  );
}
