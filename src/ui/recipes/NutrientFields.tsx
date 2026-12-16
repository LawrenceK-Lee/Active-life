import { View } from 'react-native';

import { KEY_NUTRIENTS, type KeyNutrient } from '@/domain/nutrition/macros';

import { Input } from '../Input';
import { Text } from '../Text';
import type { NutrientText } from './recipeForm';

const LABEL: Record<KeyNutrient, string> = {
  kcal: 'kcal',
  protein_g: 'Protein g',
  carbs_g: 'Carbs g',
  fat_g: 'Fat g',
  iron_mg: 'Iron mg',
};

export interface NutrientFieldsProps {
  values: NutrientText;
  onChange: (values: NutrientText) => void;
  /** e.g. "per serving" or "per 100 g", appended to each spoken label. */
  basis: string;
  error?: string;
}

/** kcal / protein / carbs / fat / iron inputs for a manual override. */
export function NutrientFields({ values, onChange, basis, error }: NutrientFieldsProps) {
  return (
    <View className="gap-1">
      <View className="flex-row flex-wrap gap-2">
        {KEY_NUTRIENTS.map((k) => (
          <View key={k} className="min-w-[96px] flex-1">
            <Input
              label={LABEL[k]}
              accessibilityLabel={`${LABEL[k]} ${basis}`}
              value={values[k]}
              onChangeText={(t) => onChange({ ...values, [k]: t })}
              keyboardType="decimal-pad"
              placeholder="–"
            />
          </View>
        ))}
      </View>
      {error ? (
        <Text variant="caption" colorClassName="text-danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
