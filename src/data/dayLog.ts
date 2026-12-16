// Calendar feed from the `day_log` view (one row per date for the caller; RLS via security_invoker).
import { useQuery, type QueryClient } from '@tanstack/react-query';

import type { DayLogEntry } from '@/domain/calendarDays';

import { useSession } from './auth';
import type { Tables } from './database.types';
import { getSupabase } from './supabase';

export type { DayLogEntry };

export const dayLogKey = (uid: string | undefined) => ['day-log', uid] as const;

/** Refresh every cached day_log range (after a workout, meal plan or cycle change). */
export function invalidateDayLog(qc: QueryClient, uid: string | undefined): Promise<void> {
  return qc.invalidateQueries({ queryKey: dayLogKey(uid) });
}

export function rowToDayLogEntry(row: Tables<'day_log'>): DayLogEntry | null {
  if (!row.date) return null;
  return {
    date: row.date,
    workoutCount: row.workout_count ?? 0,
    totalSets: row.total_sets ?? 0,
    workoutMinutes: row.workout_minutes ?? 0,
    planFinalised: !!row.plan_finalised,
    planKcal: row.plan_kcal == null ? null : Number(row.plan_kcal),
    cycleFlow: row.cycle_flow,
  };
}

/** day_log rows for `from`..`to` inclusive, oldest first. Dates with nothing logged are absent. */
export function useDayLog(from: string, to: string) {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: [...dayLogKey(uid), from, to],
    enabled: !!uid,
    queryFn: async (): Promise<DayLogEntry[]> => {
      const { data, error } = await getSupabase()
        .from('day_log')
        .select('*')
        .gte('date', from)
        .lte('date', to)
        .order('date');
      if (error) throw new Error(error.message);
      return (data ?? []).map(rowToDayLogEntry).filter((e): e is DayLogEntry => e !== null);
    },
  });
}
