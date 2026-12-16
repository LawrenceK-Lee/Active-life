import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import {
  formatDayMonth,
  monthGrid,
  monthGridRange,
  MONTH_NAMES,
  WEEKDAY_LABELS_MON_FIRST,
} from '@/domain/calendar';
import { calendarMarks, type CalendarMark, type CycleDayInput } from '@/domain/cycle';

import { Card } from '../Card';
import { Text } from '../Text';

export interface MonthCalendarProps {
  year: number;
  /** 1–12 */
  month: number;
  days: readonly CycleDayInput[];
  today: string;
  onPrev: () => void;
  onNext: () => void;
  onSelectDate: (date: string) => void;
}

const BLEEDING = new Set(['light', 'medium', 'heavy']);

function DayCell({
  date,
  inMonth,
  mark,
  today,
  onPress,
}: {
  date: string;
  inMonth: boolean;
  mark: CalendarMark | undefined;
  today: string;
  onPress: () => void;
}) {
  const isToday = date === today;
  const future = date > today;
  const bleeding = !!mark?.logged && BLEEDING.has(mark.logged);
  const spotting = mark?.logged === 'spotting';
  const day = Number(date.slice(8));

  let circle = '';
  if (bleeding) circle = 'bg-period';
  else if (mark?.predictedPeriod) circle = 'border-[1.5px] border-dashed border-period';
  else if (mark?.fertile) circle = 'bg-fertile/30';
  const ring = isToday ? 'border-2 border-primary' : '';

  const label = [
    formatDayMonth(date),
    isToday ? 'today' : null,
    bleeding ? `${mark?.logged} flow` : null,
    spotting ? 'spotting' : null,
    mark?.predictedPeriod ? 'predicted period' : null,
    mark?.fertile ? 'fertile window' : null,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      testID={`day-${date}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: future }}
      disabled={future}
      onPress={onPress}
      className={`h-11 flex-1 items-center justify-center active:opacity-70 ${inMonth ? '' : 'opacity-40'}`}
    >
      <View className={`h-9 w-9 items-center justify-center rounded-pill ${circle} ${ring}`}>
        <Text
          variant="caption"
          className={isToday ? 'font-bold' : ''}
          colorClassName={
            bleeding ? 'text-period-contrast' : future ? 'text-text-muted' : undefined
          }
        >
          {day}
        </Text>
        {spotting ? (
          <View className="absolute bottom-[3px] h-[5px] w-[5px] rounded-pill bg-period" />
        ) : null}
      </View>
    </Pressable>
  );
}

function LegendItem({ swatch, label }: { swatch: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className={`h-3 w-3 rounded-pill ${swatch}`} />
      <Text variant="caption" muted>
        {label}
      </Text>
    </View>
  );
}

/** Month grid (Monday first) with logged, predicted and fertile marks. Future days are disabled. */
export function MonthCalendar({
  year,
  month,
  days,
  today,
  onPrev,
  onNext,
  onSelectDate,
}: MonthCalendarProps) {
  const weeks = useMemo(() => monthGrid(year, month), [year, month]);
  const marks = useMemo(() => {
    const [from, to] = monthGridRange(year, month);
    return calendarMarks(days, from, to, today);
  }, [days, year, month, today]);

  return (
    <Card className="gap-2">
      <View className="flex-row items-center justify-between">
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
        <Text variant="heading" testID="calendar-title">
          {MONTH_NAMES[month - 1]} {year}
        </Text>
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
      <View className="flex-row">
        {WEEKDAY_LABELS_MON_FIRST.map((d, i) => (
          <View key={i} className="flex-1 items-center">
            <Text variant="caption" muted>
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
              date={cell.date}
              inMonth={cell.inMonth}
              mark={marks[cell.date]}
              today={today}
              onPress={() => onSelectDate(cell.date)}
            />
          ))}
        </View>
      ))}
      <View className="flex-row flex-wrap gap-x-4 gap-y-1 pt-1">
        <LegendItem swatch="bg-period" label="Period" />
        <LegendItem swatch="border-[1.5px] border-dashed border-period" label="Predicted" />
        <LegendItem swatch="bg-fertile/30" label="Fertile" />
        <LegendItem swatch="border-2 border-primary" label="Today" />
      </View>
    </Card>
  );
}
