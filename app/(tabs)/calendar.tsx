import { useMemo, useState } from 'react';

import { todayIso, useCycleDays, useCycleEnabled, useDayLog } from '@/data';
import { monthGridRange, shiftMonth } from '@/domain/calendar';
import { buildMonthCells, monthTitle } from '@/domain/calendarDays';
import { calendarMarks } from '@/domain/cycle';
import { Screen } from '@/ui';
import { CalendarMonth } from '@/ui/calendar/CalendarMonth';
import { DayDetailCard } from '@/ui/calendar/DayDetailCard';

const monthOf = (iso: string) => ({
  year: Number(iso.slice(0, 4)),
  month: Number(iso.slice(5, 7)),
});

export default function CalendarScreen() {
  const today = todayIso();
  const cycleEnabled = useCycleEnabled();
  const [view, setView] = useState(() => monthOf(today));
  const [selected, setSelected] = useState(today);
  const [from, to] = useMemo(() => monthGridRange(view.year, view.month), [view]);
  const log = useDayLog(from, to);
  const cycleDays = useCycleDays();

  // SPEC §9a: with cycle tracking off there are no cycle marks at all.
  const days = useMemo(
    () => (cycleEnabled ? (cycleDays.data ?? []) : null),
    [cycleEnabled, cycleDays.data],
  );
  const weeks = useMemo(
    () =>
      buildMonthCells({
        year: view.year,
        month: view.month,
        today,
        log: log.data ?? [],
        cycleMarks: days ? calendarMarks(days, from, to, today) : null,
      }),
    [view, today, log.data, days, from, to],
  );

  return (
    <Screen scroll>
      <CalendarMonth
        title={monthTitle(view.year, view.month, today)}
        weeks={weeks}
        selected={selected}
        showCycleLegend={cycleEnabled}
        onPrev={() => setView((v) => shiftMonth(v.year, v.month, -1))}
        onNext={() => setView((v) => shiftMonth(v.year, v.month, 1))}
        onTitlePress={() => {
          setView(monthOf(today));
          setSelected(today);
        }}
        onSelect={setSelected}
      />
      <DayDetailCard
        date={selected}
        today={today}
        entry={log.data?.find((e) => e.date === selected)}
        cycleDays={days}
      />
    </Screen>
  );
}
