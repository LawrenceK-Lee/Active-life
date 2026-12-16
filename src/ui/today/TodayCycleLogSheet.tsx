import { useCycleDays, useDeleteCycleDay, useUpsertCycleDay } from '@/data';

import { LogSheet, type LogEntry } from '../cycle/LogSheet';

/** The Cycle tab's log sheet, for one date, opened from Today's quick log. Cycle-gated by callers. */
export function TodayCycleLogSheet({
  date,
  today,
  onClose,
}: {
  date: string;
  today: string;
  onClose: () => void;
}) {
  const days = useCycleDays();
  const upsert = useUpsertCycleDay();
  const remove = useDeleteCycleDay();
  const existing = days.data?.find((d) => d.date === date);
  return (
    <LogSheet
      visible
      date={date}
      today={today}
      existing={existing}
      saving={upsert.isPending}
      deleting={remove.isPending}
      error={upsert.error?.message ?? remove.error?.message}
      onSave={(entry: LogEntry) => upsert.mutate(entry, { onSuccess: onClose })}
      onDelete={() => remove.mutate(date, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}
