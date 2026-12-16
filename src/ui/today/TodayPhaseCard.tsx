import { Pressable, View } from 'react-native';

import { PHASE_INFO, type CycleSnapshot, type Phase } from '@/domain/cycle';

import { Card } from '../Card';
import { Text } from '../Text';

// Phase → filled card + readable text (theme tokens only; full class names so Tailwind sees them).
// Fertile has no contrast token of its own; accent-contrast passes AA on it in every palette.
const PHASE_STYLE: Record<Phase, { bg: string; text: string }> = {
  menstrual: { bg: 'bg-period', text: 'text-period-contrast' },
  follicular: { bg: 'bg-primary', text: 'text-primary-contrast' },
  ovulatory: { bg: 'bg-fertile', text: 'text-accent-contrast' },
  luteal: { bg: 'bg-accent', text: 'text-accent-contrast' },
};

export interface TodayPhaseCardProps {
  snapshot: CycleSnapshot;
  onPress: () => void;
}

/** Today's phase (mockup 2). Render only with cycle tracking on. */
export function TodayPhaseCard({ snapshot: s, onPress }: TodayPhaseCardProps) {
  if (s.status === 'no-data' || s.cycleDay === null || (!s.phase && !s.isLate)) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Log your period to see your phase"
        onPress={onPress}
        className="active:opacity-80"
      >
        <Card className="flex-row items-center gap-2" testID="today-phase-empty">
          <Text className="flex-1 font-semibold">Log your period to see your phase</Text>
          <Text variant="heading" colorClassName="text-primary">
            ›
          </Text>
        </Card>
      </Pressable>
    );
  }
  const phase: Phase = s.isLate ? 'menstrual' : (s.phase as Phase);
  const info = PHASE_INFO[phase];
  const style = PHASE_STYLE[phase];
  const top = s.isLate
    ? `Period ${s.daysLate} ${s.daysLate === 1 ? 'day' : 'days'} late`
    : `${info.label} phase · day ${s.cycleDay}`;
  const headline = s.isLate ? 'It may start any day' : info.shortAdvice;
  return (
    <Pressable
      testID="today-phase-card"
      accessibilityRole="button"
      accessibilityLabel={`${top}. ${headline}. ${info.tip} Opens Cycle.`}
      onPress={onPress}
      className={`gap-1.5 rounded-card p-[14px] active:opacity-90 ${style.bg}`}
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1 gap-0.5">
          <Text variant="caption" colorClassName={style.text} className="opacity-90">
            {top}
          </Text>
          <Text variant="heading" colorClassName={style.text}>
            {headline}
          </Text>
        </View>
        <Text variant="heading" colorClassName={style.text}>
          ›
        </Text>
      </View>
      <Text variant="caption" colorClassName={style.text} className="opacity-90">
        {info.tip}
      </Text>
    </Pressable>
  );
}
