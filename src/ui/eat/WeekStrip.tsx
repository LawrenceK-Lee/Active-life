import { Platform, Pressable, View } from 'react-native';

import { Text } from '../Text';
import { dayLabel, dayOfMonth, weekDates, weekdayShort } from './format';

// react-native-web ignores hitSlop: a centred, invisible 44px hit area (public/index.html) stands in on web.
const WEB_HIT = Platform.OS === 'web' ? ' web-hit-44' : '';

export interface WeekStripProps {
  weekStart: string;
  selected: string;
  today: string;
  /** Dates whose plan is finalised. */
  finalised: ReadonlySet<string>;
  onSelect: (date: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
}

function Arrow({ symbol, label, onPress }: { symbol: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      className={`h-11 w-8 items-center justify-center active:opacity-80${WEB_HIT}`}
    >
      <Text variant="heading" muted>
        {symbol}
      </Text>
    </Pressable>
  );
}

/** Mon–Sun day picker with prev/next week arrows (mockup 7). */
export function WeekStrip({
  weekStart,
  selected,
  today,
  finalised,
  onSelect,
  onPrevWeek,
  onNextWeek,
}: WeekStripProps) {
  return (
    <View className="flex-row items-center gap-1">
      <Arrow symbol="‹" label="Previous week" onPress={onPrevWeek} />
      <View className="flex-1 flex-row gap-1">
        {weekDates(weekStart).map((date) => {
          const isSelected = date === selected;
          const isToday = date === today;
          const done = finalised.has(date);
          const color = isSelected ? 'text-primary-contrast' : undefined;
          return (
            <Pressable
              key={date}
              testID={`week-day-${date}`}
              accessibilityRole="button"
              accessibilityLabel={`${dayLabel(date)}${isToday ? ', today' : ''}${done ? ', finalised' : ''}`}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(date)}
              className={`min-h-[48px] flex-1 items-center justify-center rounded-input py-1.5 active:opacity-80 ${
                isSelected ? 'bg-primary' : 'bg-surface'
              } ${isToday && !isSelected ? 'border-[1.5px] border-primary' : ''}`}
            >
              <Text variant="caption" className="text-[11px]" colorClassName={color} muted={!color}>
                {weekdayShort(date)}
              </Text>
              <Text variant="caption" className="font-semibold" colorClassName={color}>
                {dayOfMonth(date)}
              </Text>
              <Text
                className="h-3 text-[9px] leading-3"
                colorClassName={isSelected ? 'text-primary-contrast' : 'text-success'}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                {done ? '✓' : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Arrow symbol="›" label="Next week" onPress={onNextWeek} />
    </View>
  );
}
