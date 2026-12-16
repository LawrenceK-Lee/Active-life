import { Pressable, View } from 'react-native';

import { WEEKDAY_LABELS_MON_FIRST } from '@/domain/calendar';
import type { CalendarDayCell, CycleTint } from '@/domain/calendarDays';

import { Card } from '../Card';
import { Text } from '../Text';

export interface CalendarMonthProps {
  title: string;
  weeks: CalendarDayCell[][];
  selected: string;
  /** Period / predicted / fertile legend entries (cycle tracking on). */
  showCycleLegend: boolean;
  onPrev: () => void;
  onNext: () => void;
  onTitlePress: () => void;
  onSelect: (date: string) => void;
}

// Full class names so Tailwind sees them; colours are theme tokens only.
const TINT_CLASS: Record<CycleTint, string> = {
  period: 'bg-period',
  predicted: 'border-[1.5px] border-dashed border-period',
  fertile: 'bg-fertile/30',
};

function DayCell({
  cell,
  selected,
  onPress,
}: {
  cell: CalendarDayCell;
  selected: boolean;
  onPress: () => void;
}) {
  const tint = cell.tint ? TINT_CLASS[cell.tint] : '';
  const ring = cell.isToday ? 'border-2 border-primary' : 'border-2 border-transparent';
  return (
    <Pressable
      testID={`cal-day-${cell.date}`}
      accessibilityRole="button"
      accessibilityLabel={cell.accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`h-12 flex-1 items-center justify-center rounded-input active:opacity-70 ${selected ? 'bg-surface-2' : ''} ${cell.inMonth ? '' : 'opacity-40'}`}
    >
      <View className={`h-10 w-10 items-center justify-center rounded-input ${ring}`}>
        <View
          testID={cell.tint ? `cal-tint-${cell.tint}-${cell.date}` : undefined}
          className={`h-full w-full items-center justify-center rounded-[8px] ${tint}`}
        >
          <Text
            variant="caption"
            className={cell.isToday || selected ? 'font-bold' : ''}
            colorClassName={cell.tint === 'period' ? 'text-period-contrast' : undefined}
          >
            {cell.day}
          </Text>
          <View className="h-[6px] flex-row gap-[3px]">
            {cell.workout ? (
              <View
                testID={`cal-dot-workout-${cell.date}`}
                className="h-[6px] w-[6px] rounded-pill border-[1.5px] border-surface bg-primary"
              />
            ) : null}
            {cell.mealsFinalised ? (
              <View
                testID={`cal-dot-meals-${cell.date}`}
                className="h-[6px] w-[6px] rounded-pill border-[1.5px] border-surface bg-accent"
              />
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function LegendItem({ swatch, label, dot }: { swatch: string; label: string; dot?: boolean }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className={`${dot ? 'h-2 w-2 rounded-pill' : 'h-3 w-3 rounded-[3px]'} ${swatch}`} />
      <Text variant="caption" muted>
        {label}
      </Text>
    </View>
  );
}

/** Calendar tab month view (mockup 8): Monday-first grid, dots, cycle tints, legend. */
export function CalendarMonth({
  title,
  weeks,
  selected,
  showCycleLegend,
  onPrev,
  onNext,
  onTitlePress,
  onSelect,
}: CalendarMonthProps) {
  return (
    <Card className="gap-2">
      <View className="flex-row items-center justify-between">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}. Go to this month`}
          accessibilityHint="Shows the current month"
          onPress={onTitlePress}
          hitSlop={8}
          className="min-h-[44px] justify-center px-1 active:opacity-70"
        >
          <Text variant="title" testID="calendar-month-title">
            {title}
          </Text>
        </Pressable>
        <View className="flex-row">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={onPrev}
            hitSlop={8}
            className="h-11 w-11 items-center justify-center rounded-pill active:bg-surface-2"
          >
            <Text variant="heading" colorClassName="text-primary">
              ‹
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={onNext}
            hitSlop={8}
            className="h-11 w-11 items-center justify-center rounded-pill active:bg-surface-2"
          >
            <Text variant="heading" colorClassName="text-primary">
              ›
            </Text>
          </Pressable>
        </View>
      </View>
      <View className="flex-row">
        {WEEKDAY_LABELS_MON_FIRST.map((d, i) => (
          <View key={i} className="flex-1 items-center">
            <Text variant="caption" muted className="font-semibold">
              {d}
            </Text>
          </View>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0].date} className="flex-row">
          {week.map((cell) => (
            <DayCell
              key={cell.date}
              cell={cell}
              selected={cell.date === selected}
              onPress={() => onSelect(cell.date)}
            />
          ))}
        </View>
      ))}
      <View className="flex-row flex-wrap gap-x-4 gap-y-1 pt-1" testID="calendar-legend">
        <LegendItem swatch="bg-primary" label="Workout" dot />
        <LegendItem swatch="bg-accent" label="Meals finalised" dot />
        {showCycleLegend ? (
          <>
            <LegendItem swatch="bg-period" label="Period" />
            <LegendItem swatch="border-[1.5px] border-dashed border-period" label="Predicted" />
            <LegendItem swatch="bg-fertile/30" label="Fertile" />
          </>
        ) : null}
      </View>
    </Card>
  );
}
