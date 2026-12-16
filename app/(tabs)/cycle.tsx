import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import {
  useCycleEnabled,
  useCycleSnapshot,
  useDeleteCycleDay,
  useUpdateProfile,
  useUpsertCycleDay,
} from '@/data';
import { shiftMonth } from '@/domain/calendar';
import { useTheme } from '@/theme';
import { Button, Card, Screen, Text } from '@/ui';
import { CycleOffNotice } from '@/ui/cycle/CycleOffNotice';
import { LogSheet, type LogEntry } from '@/ui/cycle/LogSheet';
import { MonthCalendar } from '@/ui/cycle/MonthCalendar';
import { PhaseCard } from '@/ui/cycle/PhaseCard';

const DISCLAIMER = 'Predictions are estimates and not medical or contraceptive advice.';

function CycleTracker() {
  const { colors } = useTheme();
  const { snapshot, days, today, isPending, error } = useCycleSnapshot();
  const upsert = useUpsertCycleDay();
  const remove = useDeleteCycleDay();
  const [sheetDate, setSheetDate] = useState<string | null>(null);
  const [view, setView] = useState(() => ({
    year: Number(today.slice(0, 4)),
    month: Number(today.slice(5, 7)),
  }));

  const open = (date: string) => {
    upsert.reset();
    remove.reset();
    setSheetDate(date);
  };
  const close = () => setSheetDate(null);
  const existing = sheetDate ? days.find((d) => d.date === sheetDate) : undefined;

  if (isPending) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator color={colors.primary} accessibilityLabel="Loading" />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      {error ? (
        <Card>
          <Text variant="caption" colorClassName="text-danger">
            Couldn&apos;t load your cycle log: {error.message}
          </Text>
        </Card>
      ) : null}
      <PhaseCard snapshot={snapshot} today={today} onLogPeriod={() => open(today)} />
      {snapshot.status !== 'no-data' ? (
        <Button label="Log today" onPress={() => open(today)} />
      ) : null}
      <MonthCalendar
        year={view.year}
        month={view.month}
        days={days}
        today={today}
        onPrev={() => setView((v) => shiftMonth(v.year, v.month, -1))}
        onNext={() => setView((v) => shiftMonth(v.year, v.month, 1))}
        onSelectDate={open}
      />
      <View className="px-2 pb-2">
        <Text variant="caption" muted className="text-center">
          {DISCLAIMER}
        </Text>
      </View>
      {sheetDate ? (
        <LogSheet
          key={sheetDate}
          visible
          date={sheetDate}
          today={today}
          existing={existing}
          saving={upsert.isPending}
          deleting={remove.isPending}
          error={upsert.error?.message ?? remove.error?.message}
          onSave={(entry: LogEntry) => upsert.mutate(entry, { onSuccess: close })}
          onDelete={() => remove.mutate(sheetDate, { onSuccess: close })}
          onClose={close}
        />
      ) : null}
    </Screen>
  );
}

export default function CycleScreen() {
  const enabled = useCycleEnabled();
  const update = useUpdateProfile();
  if (!enabled) {
    return (
      <Screen>
        <CycleOffNotice
          onTurnOn={() => update.mutate({ cycle_tracking: true })}
          loading={update.isPending}
          error={update.error?.message}
        />
      </Screen>
    );
  }
  return <CycleTracker />;
}
