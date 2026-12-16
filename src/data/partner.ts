// Partner linking (docs/SPEC.md §5, §9.5, §9a). All link changes go through the partner RPCs;
// the partner's profile is only read via get_partner (usePartner in ./recipes). Read-only access.
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { predict, type CycleSnapshot } from '@/domain/cycle';

import { useSession } from './auth';
import { rowToCycleDay } from './cycle';
import { useProfile } from './profile';
import { usePartner } from './recipes';
import { getSupabase } from './supabase';
import { todayIso } from './today';

export interface PendingInvite {
  link_id: string;
  direction: 'incoming' | 'outgoing';
  /** The other user: inviter for incoming, invitee for outgoing; null for an unaddressed code. */
  other_username: string | null;
  /** Only set for my own (outgoing) invites. */
  invite_code: string | null;
  created_at: string;
  expires_at: string;
}

export const partnerKeys = {
  pendingInvites: (uid: string | undefined) => ['pending-invites', uid] as const,
  link: (uid: string | undefined) => ['partner', 'link', uid] as const,
  cycle: (uid: string | undefined, partnerId: string | undefined) =>
    ['partner', 'cycle', uid, partnerId] as const,
};

// ---------------------------------------------------------------------------
// Error mapping (pure; tested)
// ---------------------------------------------------------------------------

export type PartnerAction =
  'invite' | 'create-code' | 'accept-code' | 'accept' | 'decline' | 'unlink';

interface RpcErrorLike {
  code?: string | null;
  message?: string | null;
}

/** Friendly copy for a partner RPC error (codes documented in the partner_links migration). */
export function partnerErrorMessage(error: RpcErrorLike, action: PartnerAction): string {
  const message = error.message ?? '';
  switch (error.code) {
    case '42501':
      return 'Please sign in again.';
    case '22023':
      return action === 'invite' ? "You can't invite yourself." : "That's your own invite.";
    case 'P0002':
      if (action === 'invite') return 'No one has that username.';
      if (action === 'accept-code') return 'That code is invalid or has expired.';
      return 'That invite is no longer available.';
    case '55000':
    case '23505':
      return message.startsWith('That user')
        ? 'That user already has a partner or a pending invite.'
        : 'You already have a partner or a pending invite.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

async function callRpc<T>(
  action: PartnerAction,
  run: () => PromiseLike<{ data: T; error: RpcErrorLike | null }>,
): Promise<T> {
  const { data, error } = await run();
  if (error) throw new Error(partnerErrorMessage(error, action));
  return data;
}

/** `@Sam ` → `sam`. */
export function normaliseUsername(name: string): string {
  return name.trim().replace(/^@+/, '').toLowerCase();
}

/** `abcd 2345` → `ABCD2345`. */
export function normaliseInviteCode(code: string): string {
  return code.replace(/\s+/g, '').toUpperCase();
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** My open invites, both directions (pending_invites RPC). */
export function usePendingInvites() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: partnerKeys.pendingInvites(uid),
    enabled: !!uid,
    queryFn: async (): Promise<PendingInvite[]> => {
      const { data, error } = await getSupabase().rpc('pending_invites');
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => ({
        link_id: r.link_id,
        direction: r.direction === 'incoming' ? 'incoming' : 'outgoing',
        other_username: r.other_username ?? null,
        invite_code: r.invite_code ?? null,
        created_at: r.created_at,
        expires_at: r.expires_at,
      }));
    },
  });
}

/** When my active link was accepted (participants may read their own links), or null. */
export function usePartnerLinkedSince() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: partnerKeys.link(uid),
    enabled: !!uid,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await getSupabase()
        .from('partner_links')
        .select('accepted_at')
        .eq('status', 'active')
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data?.accepted_at ?? null;
    },
  });
}

export interface PartnerCycle {
  username: string | null;
  snapshot: CycleSnapshot;
  today: string;
}

/**
 * The partner's cycle snapshot, or null when there is no partner, I've hidden partner cycles
 * (profile.show_partner_cycle), they don't share (RLS returns no rows) or nothing is logged.
 */
export function usePartnerCycle(): PartnerCycle | null {
  const { session } = useSession();
  const uid = session?.user.id;
  const { data: profile } = useProfile();
  const { data: partner } = usePartner();
  const show = profile?.show_partner_cycle ?? false;
  const shared = !!partner && partner.share_cycle && partner.cycle_tracking;
  const query = useQuery({
    queryKey: partnerKeys.cycle(uid, partner?.id),
    enabled: !!uid && !!partner && show && shared,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('cycle_days')
        .select('date, flow, symptoms, moods, notes')
        .eq('user_id', partner!.id)
        .order('date', { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []).map(rowToCycleDay);
    },
  });
  const today = todayIso();
  const days = query.data;
  return useMemo(() => {
    if (!partner || !show || !shared || !days || days.length === 0) return null;
    const snapshot = predict(days, today);
    if (snapshot.status === 'no-data' || snapshot.cycleDay === null) return null;
    return { username: partner.username, snapshot, today };
  }, [partner, show, shared, days, today]);
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

/** After a link change: partner, profile, recipes (RLS scope) and invites all move. */
function invalidateLinkChange(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['partner'] }),
    qc.invalidateQueries({ queryKey: ['profile'] }),
    qc.invalidateQueries({ queryKey: ['recipes'] }),
    qc.invalidateQueries({ queryKey: ['tags'] }),
    qc.invalidateQueries({ queryKey: ['pending-invites'] }),
  ]);
}

function invalidateInvites(qc: QueryClient) {
  return qc.invalidateQueries({ queryKey: ['pending-invites'] });
}

/** Returns my pending invite code, creating one if needed. */
export function useCreateInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => callRpc('create-code', () => getSupabase().rpc('create_invite')),
    onSuccess: () => invalidateInvites(qc),
  });
}

/** Invites a user by username (with or without the @). Returns the normalised username. */
export function useInviteByUsername() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string): Promise<string> => {
      const n = normaliseUsername(name);
      if (n === '') throw new Error('Enter a username.');
      await callRpc('invite', () => getSupabase().rpc('invite_by_username', { name: n }));
      return n;
    },
    onSuccess: () => invalidateInvites(qc),
  });
}

/** Joins with an invite code. */
export function useAcceptInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => {
      const c = normaliseInviteCode(code);
      if (c === '') throw new Error('Enter an invite code.');
      return callRpc('accept-code', () => getSupabase().rpc('accept_invite', { code: c }));
    },
    onSuccess: () => invalidateLinkChange(qc),
  });
}

/** Accepts a username invite addressed to me. */
export function useAcceptInviteFrom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (linkId: string) =>
      callRpc('accept', () => getSupabase().rpc('accept_invite_from', { link_id: linkId })),
    onSuccess: () => invalidateLinkChange(qc),
  });
}

/** Declines an incoming invite, or cancels one I sent. */
export function useDeclineInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (linkId: string) =>
      callRpc('decline', () => getSupabase().rpc('decline_invite', { link_id: linkId })),
    onSuccess: () => invalidateInvites(qc),
  });
}

/** Ends the active partnership. */
export function useUnlink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => callRpc('unlink', () => getSupabase().rpc('unlink')),
    onSuccess: () => invalidateLinkChange(qc),
  });
}
