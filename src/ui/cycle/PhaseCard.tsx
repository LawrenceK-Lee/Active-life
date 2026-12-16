import { View } from 'react-native';

import { formatDayMonth } from '@/domain/calendar';
import { PHASE_INFO, type CycleSnapshot } from '@/domain/cycle';
import { diffDays } from '@/domain/dates';

import { Button } from '../Button';
import { Card } from '../Card';
import { Text } from '../Text';
import { PhaseRing } from './PhaseRing';

export interface PhaseCardProps {
  snapshot: CycleSnapshot;
  today: string;
  onLogPeriod: () => void;
}

/** Copy lines beside the ring, by status. Exported for tests. */
export function phaseLines(s: CycleSnapshot, today: string): string[] {
  const lines: string[] = [];
  if (s.isLate) {
    lines.push(`Period ${s.daysLate} ${s.daysLate === 1 ? 'day' : 'days'} late`);
    return lines;
  }
  if (s.fertileWindow) {
    const [from, to] = s.fertileWindow;
    if (today >= from && today <= to) lines.push('Fertile window now');
    else if (today < from) {
      const n = diffDays(from, today);
      lines.push(`Fertile window in ~${n} ${n === 1 ? 'day' : 'days'}`);
    }
  }
  if (s.status === 'irregular' && s.nextPeriodWindow) {
    const [a, b] = s.nextPeriodWindow;
    lines.push(`Next period ${formatDayMonth(a)} – ${formatDayMonth(b)}`);
  } else if (s.nextPeriodStart) {
    lines.push(`Next period ~${formatDayMonth(s.nextPeriodStart)}`);
  }
  return lines;
}

export function PhaseCard({ snapshot: s, today, onLogPeriod }: PhaseCardProps) {
  if (s.status === 'no-data' || s.cycleDay === null) {
    return (
      <Card className="items-start gap-2" testID="phase-card-empty">
        <Text variant="heading">No periods logged yet</Text>
        <Text variant="caption" muted>
          Log your period to see your phase and predictions.
        </Text>
        <Button label="Log your period" onPress={onLogPeriod} />
      </Card>
    );
  }
  const info = s.phase ? PHASE_INFO[s.phase] : null;
  return (
    <Card className="gap-3" testID="phase-card">
      <View className="flex-row items-center gap-4">
        <PhaseRing
          cycleDay={s.cycleDay}
          cycleLength={s.stats.cycleLength}
          periodLength={s.stats.periodLength}
          showFertile={!s.isLate}
        />
        <View className="flex-1 gap-1">
          {info ? <Text variant="heading">{info.label}</Text> : null}
          {info ? <Text variant="caption">{info.shortAdvice}</Text> : null}
          {phaseLines(s, today).map((line) => (
            <Text key={line} variant="caption" muted>
              {line}
            </Text>
          ))}
        </View>
      </View>
      {s.status === 'learning' ? (
        <Text variant="caption" muted>
          Log a couple of cycles for better predictions.
        </Text>
      ) : null}
    </Card>
  );
}
