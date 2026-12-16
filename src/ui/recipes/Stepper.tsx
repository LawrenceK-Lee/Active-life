import { Pressable, View } from 'react-native';

import { Text } from '../Text';

export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Spoken name, e.g. "Servings". */
  label: string;
}

function StepButton({
  symbol,
  label,
  disabled,
  onPress,
}: {
  symbol: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      className={`h-9 w-9 items-center justify-center rounded-pill bg-surface-2 active:opacity-80 ${disabled ? 'opacity-50' : ''}`}
    >
      <Text className="font-semibold">{symbol}</Text>
    </Pressable>
  );
}

/** − value + stepper (whole numbers). */
export function Stepper({ value, onChange, min = 1, max = 99, label }: StepperProps) {
  return (
    <View className="flex-row items-center gap-3">
      <StepButton
        symbol="−"
        label={`Fewer ${label.toLowerCase()}`}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - 1))}
      />
      <Text
        className="min-w-[24px] text-center font-bold"
        accessibilityLabel={`${value} ${label.toLowerCase()}`}
        accessibilityLiveRegion="polite"
      >
        {value}
      </Text>
      <StepButton
        symbol="+"
        label={`More ${label.toLowerCase()}`}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + 1))}
      />
    </View>
  );
}
