import { View } from 'react-native';

import { formatKcal, formatMacroG, formatMg } from '@/domain/nutrition/macros';
import type { Nutrients } from '@/domain/nutrition/types';

import { Text } from '../Text';

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${value} ${label}`}
      className="flex-1 items-center rounded-input bg-surface-2 py-2"
    >
      <Text className="font-bold">{value}</Text>
      <Text variant="caption" muted className="text-[11px]">
        {label}
      </Text>
    </View>
  );
}

/** kcal / protein / carbs / fat / iron per serving (mockup 6). */
export function MacroGrid({
  n,
}: {
  n: Pick<Nutrients, 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'iron_mg'>;
}) {
  const g = (v: number | null) => (v == null ? '–' : `${formatMacroG(v)}g`);
  return (
    <View className="flex-row gap-1.5" testID="macro-grid">
      <Tile value={formatKcal(n.kcal)} label="kcal" />
      <Tile value={g(n.protein_g)} label="protein" />
      <Tile value={g(n.carbs_g)} label="carbs" />
      <Tile value={g(n.fat_g)} label="fat" />
      <Tile value={formatMg(n.iron_mg)} label="iron mg" />
    </View>
  );
}
