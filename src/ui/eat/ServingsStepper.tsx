import { Platform, Pressable, View } from 'react-native';

import { Text } from '../Text';

// react-native-web ignores hitSlop: a centred, invisible 44px hit area (public/index.html) stands in on web.
const WEB_HIT = Platform.OS === 'web' ? ' web-hit-44' : '';

export interface ServingsStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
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
      className={`h-9 w-9 items-center justify-center rounded-pill bg-surface-2 active:opacity-80 ${disabled ? 'opacity-50' : ''}${WEB_HIT}`}
    >
      <Text className="font-semibold">{symbol}</Text>
    </Pressable>
  );
}

const round = (n: number) => Math.round(n * 100) / 100;

/** − value + stepper for servings in half steps (the planner suggests 1.5 servings too). */
export function ServingsStepper({
  value,
  onChange,
  min = 0.5,
  max = 10,
  step = 0.5,
}: ServingsStepperProps) {
  return (
    <View className="flex-row items-center gap-3">
      <StepButton
        symbol="−"
        label="Fewer servings"
        disabled={value <= min}
        onPress={() => onChange(round(Math.max(min, value - step)))}
      />
      <Text
        testID="servings-value"
        className="min-w-[32px] text-center font-bold"
        accessibilityLabel={`${value} servings`}
        accessibilityLiveRegion="polite"
      >
        {round(value)}
      </Text>
      <StepButton
        symbol="+"
        label="More servings"
        disabled={value >= max}
        onPress={() => onChange(round(Math.min(max, value + step)))}
      />
    </View>
  );
}
