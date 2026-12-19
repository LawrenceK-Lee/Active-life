import { View } from 'react-native';

import { useProfile, useUpdateProfile } from '@/data';

import { Card } from '../Card';
import { Text } from '../Text';
import { Toggle } from '../Toggle';

/** Settings → Macros: show macros on recipes. (Sex for calorie estimates is in Profile & goals.) */
export function MacrosCard() {
  const { data: profile } = useProfile();
  const macrosUpdate = useUpdateProfile();
  const showMacros = macrosUpdate.isPending
    ? (macrosUpdate.variables?.show_macros ?? profile?.show_macros ?? false)
    : (profile?.show_macros ?? false);
  const error = macrosUpdate.error?.message;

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
      {error ? (
        <Text variant="caption" colorClassName="text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </Card>
  );
}
