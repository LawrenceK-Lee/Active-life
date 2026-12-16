// Cycle phase lookup for the training engine (SPEC §6, §9a). Phases are estimates.
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { phaseOn, type CycleDayInput, type Flow, type Phase } from '@/domain/cycle';

import { useSession } from './auth';
import { cycleDaysKey, useCycleEnabled } from './cycle';
import { getSupabase } from './supabase';
import { todayIso } from './today';

export type PhaseFor = (date: string) => Phase | null;

const FLOWS: readonly Flow[] = ['none', 'spotting', 'light', 'medium', 'heavy'];

/** The user's own flow days (never a partner's). Keyed under cycle-days so cycle edits refresh it. */
function useOwnFlowDays(enabled: boolean) {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: [...cycleDaysKey(uid), 'flow'],
    enabled: enabled && !!uid,
    queryFn: async (): Promise<CycleDayInput[]> => {
      const { data, error } = await getSupabase()
        .from('cycle_days')
        .select('date, flow')
        .eq('user_id', uid!)
        .order('date', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        date: row.date,
        flow: (FLOWS as readonly string[]).includes(row.flow) ? (row.flow as Flow) : 'none',
      }));
    },
  });
}

export type PhaseForState = {
  phaseFor: PhaseFor | null;
  /** True while cycle days are still loading (only when tracking is on). */
  isLoading: boolean;
};

export function usePhaseForState(): PhaseForState {
  const enabled = useCycleEnabled();
  const days = useOwnFlowDays(enabled);
  const today = todayIso();
  const data = days.data;
  const phaseFor = useMemo<PhaseFor | null>(() => {
    if (!enabled || !data) return null;
    return (date: string) => phaseOn(data, date, today);
  }, [enabled, data, today]);
  return { phaseFor, isLoading: enabled && days.isLoading };
}

/**
 * `null` when cycle tracking is off (no-cycle mode); otherwise a lookup of the phase for any
 * date from the user's own logged days (`null` for dates the engine can't place).
 */
export function usePhaseFor(): PhaseFor | null {
  return usePhaseForState().phaseFor;
}
