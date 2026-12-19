import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatClock, warmupTotalSeconds, type WarmupState } from '@/domain/training/session';

import { Button } from '../Button';
import { Card } from '../Card';
import { Text } from '../Text';

export interface WarmupCardProps {
  warmup: WarmupState;
  /** Seconds left of the current move (running only). */
  remainingSeconds: number;
  onStart: () => void;
  onSkipMove: () => void;
  onSkipWarmup: () => void;
}

/** "Warm-up · 6 min". */
export function warmupTitle(warmup: WarmupState): string {
  const minutes = Math.max(1, Math.round(warmupTotalSeconds(warmup.moves) / 60));
  return `Warm-up · ${minutes} min`;
}

/**
 * Collapsible warm-up at the top of the session: the move list and "Start warm-up"; while
 * running, the current move with its countdown and what's next. Hidden once skipped.
 */
export function WarmupCard({
  warmup,
  remainingSeconds,
  onStart,
  onSkipMove,
  onSkipWarmup,
}: WarmupCardProps) {
  const done = warmup.status === 'done';
  const [open, setOpen] = useState(!done);
  if (warmup.status === 'skipped') return null;
  const expanded = open && !done;
  const running = warmup.status === 'running';
  const current = running ? warmup.moves[warmup.index] : null;
  const next = running ? (warmup.moves[warmup.index + 1] ?? null) : null;
  const title = warmupTitle(warmup);

  return (
    <Card className="gap-3" testID="warmup-card">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        disabled={done}
        accessibilityRole="button"
        accessibilityState={{ expanded, disabled: done }}
        accessibilityLabel={
          done ? `${title}, done` : `${title}, ${expanded ? 'collapse' : 'expand'}`
        }
        className="min-h-[44px] flex-row items-center justify-between"
      >
        <Text variant="heading">{title}</Text>
        {done ? (
          <Text className="font-semibold" colorClassName="text-success">
            Done ✓
          </Text>
        ) : (
          <Text variant="heading" muted accessibilityElementsHidden importantForAccessibility="no">
            {expanded ? '⌃' : '⌄'}
          </Text>
        )}
      </Pressable>
      {current ? (
        <View className="gap-1 rounded-input bg-accent px-3 py-2.5" testID="warmup-running">
          <Text variant="caption" colorClassName="text-accent-contrast">
            Move {warmup.index + 1} of {warmup.moves.length}
          </Text>
          <View
            className="flex-row items-center justify-between gap-2"
            accessible
            accessibilityLabel={`${current.name}, ${formatClock(remainingSeconds)} left`}
          >
            <Text variant="heading" colorClassName="text-accent-contrast" className="flex-1">
              {current.name}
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
          <Text variant="caption" colorClassName="text-accent-contrast">
            {next ? `Next up: ${next.name}` : 'Last move'}
          </Text>
        </View>
      ) : null}
      {expanded ? (
        <View className="gap-1" testID="warmup-moves">
          {warmup.moves.map((move, i) => {
            const isCurrent = running && i === warmup.index;
            const passed = running && i < warmup.index;
            return (
              <View key={move.slug} className="min-h-[28px] flex-row items-center gap-3">
                <Text
                  className={`flex-1 ${isCurrent ? 'font-semibold' : ''}`}
                  muted={passed}
                  colorClassName={isCurrent ? 'text-primary' : undefined}
                >
                  {move.name}
                </Text>
                <Text variant="caption" muted>
                  {move.seconds} s
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
      {!done ? (
        running ? (
          <View className="flex-row gap-2">
            <Button label="Skip move" variant="ghost" onPress={onSkipMove} className="flex-1" />
            <Button
              label="Skip warm-up"
              variant="ghost"
              onPress={onSkipWarmup}
              className="flex-1"
            />
          </View>
        ) : (
          <>
            <Button label="Start warm-up" onPress={onStart} />
            <Button label="Skip warm-up" variant="ghost" onPress={onSkipWarmup} />
          </>
        )
      ) : null}
    </Card>
  );
}
