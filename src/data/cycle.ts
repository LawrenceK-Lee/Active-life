// Cycle data hooks (docs/SPEC.md §6, §9a). Predictions are estimates, not medical advice.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { predict, type CycleDayInput, type CycleSnapshot, type Flow } from '@/domain/cycle';

import { useSession } from './auth';
import type { Tables } from './database.types';
import { invalidateDayLog } from './dayLog';
import { useProfile } from './profile';
import { getSupabase } from './supabase';
import { todayIso } from './today';

export const FLOWS: readonly Flow[] = ['none', 'spotting', 'light', 'medium', 'heavy'];

export type CycleDay = CycleDayInput & {
  symptoms: string[];
  moods: string[];
  notes: string | null;
};

/** What the log sheet saves for one date. */
export type CycleDayUpsert = CycleDay;

export const cycleDaysKey = (uid: string | undefined) => ['cycle-days', uid] as const;

/**
 * The single selector for cycle tracking (SPEC §9a). Every cycle UI element and engine call is
 * gated on it; nothing else reads `profile.cycle_tracking`.
 */
export function useCycleEnabled(): boolean {
  const { data: profile } = useProfile();
  return profile?.cycle_tracking ?? false;
}

function toFlow(value: string): Flow {
  return (FLOWS as readonly string[]).includes(value) ? (value as Flow) : 'none';
}

export function rowToCycleDay(
  row: Pick<Tables<'cycle_days'>, 'date' | 'flow' | 'symptoms' | 'moods' | 'notes'>,
): CycleDay {
  return {
    date: row.date,
    flow: toFlow(row.flow),
    symptoms: row.symptoms ?? [],
    moods: row.moods ?? [],
    notes: row.notes,
  };
}

function sortByDate(days: CycleDay[]): CycleDay[] {
  return [...days].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The signed-in user's own cycle days, oldest first. RLS may also expose a partner's rows. */
export function useCycleDays() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: cycleDaysKey(uid),
    enabled: !!uid,
    queryFn: async (): Promise<CycleDay[]> => {
      const { data, error } = await getSupabase()
        .from('cycle_days')
        .select('date, flow, symptoms, moods, notes')
        .eq('user_id', uid!)
        .order('date', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []).map(rowToCycleDay);
    },
  });
}

export function useUpsertCycleDay() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const uid = session?.user.id;
  const key = cycleDaysKey(uid);
  return useMutation({
    mutationFn: async (day: CycleDayUpsert): Promise<void> => {
      if (!uid) throw new Error('Not signed in.');
      const { error } = await getSupabase().from('cycle_days').upsert(
        {
          user_id: uid,
          date: day.date,
          flow: day.flow,
          symptoms: day.symptoms,
          moods: day.moods,
          notes: day.notes,
        },
        { onConflict: 'user_id,date' },
      );
      if (error) throw new Error(error.message);
    },
    onMutate: async (day) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<CycleDay[]>(key);
      queryClient.setQueryData<CycleDay[]>(key, (old) =>
        sortByDate([...(old ?? []).filter((d) => d.date !== day.date), day]),
      );
      return { previous };
    },
    onError: (_e, _day, context) => {
      if (context) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        invalidateDayLog(queryClient, uid),
      ]),
  });
}

export function useDeleteCycleDay() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const uid = session?.user.id;
  const key = cycleDaysKey(uid);
  return useMutation({
    mutationFn: async (date: string): Promise<void> => {
      if (!uid) throw new Error('Not signed in.');
      const { error } = await getSupabase()
        .from('cycle_days')
        .delete()
        .eq('user_id', uid)
        .eq('date', date);
      if (error) throw new Error(error.message);
    },
    onMutate: async (date) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<CycleDay[]>(key);
      queryClient.setQueryData<CycleDay[]>(key, (old) =>
        (old ?? []).filter((d) => d.date !== date),
      );
      return { previous };
    },
    onError: (_e, _date, context) => {
      if (context) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        invalidateDayLog(queryClient, uid),
      ]),
  });
}

/** Where the cycle stands today, from the user's logged days. */
export function useCycleSnapshot(): {
  snapshot: CycleSnapshot;
  days: CycleDay[];
  today: string;
  isPending: boolean;
  error: Error | null;
} {
  const query = useCycleDays();
  const today = todayIso();
  const days = useMemo(() => query.data ?? [], [query.data]);
  const snapshot = useMemo(() => predict(days, today), [days, today]);
  return { snapshot, days, today, isPending: query.isPending, error: query.error };
}
