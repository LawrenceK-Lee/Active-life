import { Pressable, View } from 'react-native';

import { formatClock } from '@/domain/training/session';

import { Text } from '../Text';

export interface RestTimerBarProps {
  remainingSeconds: number;
  onMinus: () => void;
  onPlus: () => void;
  onSkip: () => void;
}

function TimerButton({
  label,
  accessibilityLabel,
  onPress,
  strong,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  strong?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className={`min-h-[44px] min-w-[52px] items-center justify-center rounded-pill px-3 active:opacity-80 ${strong ? 'bg-surface' : 'bg-surface/30'}`}
    >
      <Text
        variant="caption"
        className="font-semibold"
        colorClassName={strong ? 'text-text' : 'text-accent-contrast'}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Accent rest countdown with −15s / +15s / Skip. */
export function RestTimerBar({ remainingSeconds, onMinus, onPlus, onSkip }: RestTimerBarProps) {
  return (
    <View
      testID="rest-timer"
      className="flex-row items-center justify-between rounded-card bg-accent px-3 py-2.5"
    >
      <View accessible accessibilityLabel={`Rest, ${formatClock(remainingSeconds)} left`}>
        <Text variant="caption" colorClassName="text-accent-contrast">
          Rest
        </Text>
        <Text
          variant="display"
          colorClassName="text-accent-contrast"
          style={{ fontVariant: ['tabular-nums'] }}
          accessibilityRole="timer"
        >
          {formatClock(remainingSeconds)}
        </Text>
      </View>
      <View className="flex-row gap-2">
        <TimerButton label="−15s" accessibilityLabel="Rest 15 seconds less" onPress={onMinus} />
        <TimerButton label="+15s" accessibilityLabel="Rest 15 seconds more" onPress={onPlus} />
        <TimerButton label="Skip" accessibilityLabel="Skip rest" onPress={onSkip} strong />
      </View>
    </View>
  );
}
