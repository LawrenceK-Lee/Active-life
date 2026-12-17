// Active Life Pro status for the signed-in user, and access-code redemption.
// Rows are written only by the server (store webhook, owner grants, redeem_access_code).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { normaliseAccessCode, proStatus, type ProStatus } from '@/domain/pro';

import { useSession } from './auth';
import { getSupabase } from './supabase';

export const entitlementsKey = (userId: string | undefined) => ['entitlements', userId] as const;

export function useProStatus(): { status: ProStatus; isPending: boolean } {
  const { session } = useSession();
  const userId = session?.user.id;
  const query = useQuery({
    queryKey: entitlementsKey(userId),
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('entitlements')
        .select('source, starts_at, expires_at, revoked_at');
      if (error) throw new Error(error.message);
      return data;
    },
  });
  return {
    status: proStatus(query.data ?? [], new Date().toISOString()),
    isPending: query.isPending && !!userId,
  };
}

/** Redeems an access code; resolves to the access end date (null: no end). */
export function useRedeemAccessCode() {
  const qc = useQueryClient();
  const { session } = useSession();
  return useMutation({
    mutationFn: async (raw: string): Promise<string | null> => {
      const { data, error } = await getSupabase().rpc('redeem_access_code', {
        p_code: normaliseAccessCode(raw),
      });
      // The function raises friendly messages ("That code isn't valid.").
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: entitlementsKey(session?.user.id) }),
  });
}
