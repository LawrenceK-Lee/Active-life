import { View } from 'react-native';

import { usePartnerCycle, type PartnerCycle } from '@/data';
import { formatDayMonth } from '@/domain/calendar';
import { PHASE_INFO, type Phase } from '@/domain/cycle';

import { Card } from '../Card';
import { Text } from '../Text';

// Phase → theme token (full class names so Tailwind sees them). Same period/fertile colours as the ring.
const PHASE_DOT: Record<Phase, string> = {
  menstrual: 'bg-period',
  follicular: 'bg-primary',
  ovulatory: 'bg-fertile',
  luteal: 'bg-accent',
};

/** "@sam · Luteal · day 22 · next period ~3 Jan". Exported for tests. */
export function partnerCycleLine({ username, snapshot: s }: PartnerCycle): string {
  const parts: string[] = [username ? `@${username}` : 'Partner'];
  if (s.isLate) {
    parts.push(`period ${s.daysLate} ${s.daysLate === 1 ? 'day' : 'days'} late`);
    return parts.join(' · ');
  }
  if (s.phase) parts.push(PHASE_INFO[s.phase].label);
  if (s.cycleDay !== null) parts.push(`day ${s.cycleDay}`);
  if (s.nextPeriodStart) parts.push(`next period ~${formatDayMonth(s.nextPeriodStart)}`);
  return parts.join(' · ');
}

/** Compact, read-only card of the partner's cycle. Renders nothing unless it is shared. */
export function PartnerCycleCard() {
  const cycle = usePartnerCycle();
  if (!cycle) return null;
  const phase = cycle.snapshot.isLate ? 'menstrual' : cycle.snapshot.phase;
  return (
    <Card className="gap-1 py-[10px]" testID="partner-cycle-card">
      <View className="flex-row items-center gap-2">
        <View
          className={`h-2.5 w-2.5 rounded-pill ${phase ? PHASE_DOT[phase] : 'bg-border'}`}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <Text className="flex-1 font-semibold">{partnerCycleLine(cycle)}</Text>
      </View>
      <Text variant="caption" muted>
        Partner · read only
      </Text>
    </Card>
  );
}
