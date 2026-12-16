import { Pressable, View } from 'react-native';

import { Text } from '../Text';

export interface Segment<K extends string> {
  key: K;
  label: string;
}

export interface SegmentedControlProps<K extends string> {
  segments: readonly Segment<K>[];
  value: K;
  onChange: (key: K) => void;
  accessibilityLabel: string;
  className?: string;
}

/** Pill-shaped segmented control (e.g. Plan | Recipes, Mine | Partner | Both). */
export function SegmentedControl<K extends string>({
  segments,
  value,
  onChange,
  accessibilityLabel,
  className,
}: SegmentedControlProps<K>) {
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      className={`flex-row rounded-pill bg-surface-2 p-1 ${className ?? ''}`}
    >
      {segments.map((s) => {
        const selected = s.key === value;
        return (
          <Pressable
            key={s.key}
            accessibilityRole="tab"
            accessibilityLabel={s.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(s.key)}
            className={`min-h-[36px] flex-1 items-center justify-center rounded-pill px-3 ${selected ? 'bg-primary' : ''}`}
          >
            <Text
              variant="caption"
              className="font-semibold"
              colorClassName={selected ? 'text-primary-contrast' : 'text-text'}
            >
              {s.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
