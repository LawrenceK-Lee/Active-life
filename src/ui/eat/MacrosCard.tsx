import { View } from 'react-native';

import { useProfile, useUpdateProfile } from '@/data';

import { Card } from '../Card';
import { Chip } from '../Chip';
import { Text } from '../Text';
import { Toggle } from '../Toggle';

const SEX_OPTIONS: readonly { value: 'female' | 'male' | null; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: null, label: 'Prefer not to say' },
];

/** Settings → Macros: show macros on recipes, and the optional sex for calorie estimates. */
export function MacrosCard() {
  const { data: profile } = useProfile();
  // One mutation per control, so each shows its own pending value while saving.
  const macrosUpdate = useUpdateProfile();
  const sexUpdate = useUpdateProfile();
  const showMacros = macrosUpdate.isPending
    ? (macrosUpdate.variables?.show_macros ?? profile?.show_macros ?? true)
    : (profile?.show_macros ?? true);
  const sex =
    sexUpdate.isPending && sexUpdate.variables && 'sex' in sexUpdate.variables
      ? (sexUpdate.variables.sex ?? null)
      : (profile?.sex ?? null);
  const error = macrosUpdate.error?.message ?? sexUpdate.error?.message;

  return (
    <Card className="gap-3">
      <Text variant="heading">Macros</Text>
      <View className="flex-row items-center gap-3">
        <View className="flex-1 gap-0.5">
          <Text className="font-semibold">Show macros on recipes</Text>
          <Text variant="caption" muted>
            kcal, protein, carbs, fat and iron per serving
          </Text>
        </View>
        <Toggle
          testID="toggle-show-macros"
          accessibilityLabel="Show macros on recipes"
          value={showMacros}
          onValueChange={(v) => macrosUpdate.mutate({ show_macros: v })}
        />
      </View>
      <View className="gap-1.5">
        <Text className="font-semibold">For calorie estimates</Text>
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-1.5">
          {SEX_OPTIONS.map((o) => (
            <Chip
              key={o.label}
              testID={`sex-${o.value ?? 'none'}`}
              label={o.label}
              selected={sex === o.value}
              onPress={() => sexUpdate.mutate({ sex: o.value })}
            />
          ))}
        </View>
        <Text variant="caption" muted>
          Optional. Only used to estimate calorie targets.
        </Text>
      </View>
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Card>
  );
}
