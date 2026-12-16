import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '../Text';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  onPress: () => void;
  right?: ReactNode;
  accessibilityHint?: string;
  testID?: string;
}

/** A tappable card row with a chevron (44px+ target). */
export function ListRow({
  title,
  subtitle,
  onPress,
  right,
  accessibilityHint,
  testID,
}: ListRowProps) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      className="min-h-[52px] flex-row items-center gap-3 rounded-card border border-border bg-surface px-[14px] py-3 active:opacity-80"
    >
      <View className="flex-1 gap-0.5">
        <Text className="font-semibold">{title}</Text>
        {subtitle ? (
          <Text variant="caption" muted>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      <Text muted accessibilityElementsHidden importantForAccessibility="no">
        ›
      </Text>
    </Pressable>
  );
}
