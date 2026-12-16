import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { checkUsername, onboardingToProfileUpdate, resolveGate, type Gate } from '@/domain/account';
import { THEME_IDS, useThemeStore, type ThemeId, type ThemeMode } from '@/theme';

import { useSession } from './auth';
import type { Tables, TablesUpdate } from './database.types';
import { selectOnboardingAnswers, useOnboardingStore } from './onboardingStore';
import { getSupabase } from './supabase';

export type Profile = Tables<'profiles'>;
export type ProfileUpdate = TablesUpdate<'profiles'>;

export const profileKey = (uid: string | undefined) => ['profile', uid] as const;

// ---------------------------------------------------------------------------
// Profile read / update
// ---------------------------------------------------------------------------

export function useProfile() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: profileKey(uid),
    enabled: !!uid,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await getSupabase()
        .from('profiles')
        .select('*')
        .eq('id', uid!)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const uid = session?.user.id;
  return useMutation({
    mutationFn: async (patch: ProfileUpdate): Promise<Profile> => {
      if (!uid) throw new Error('Not signed in.');
      const { data, error } = await getSupabase()
        .from('profiles')
        .update(patch)
        .eq('id', uid)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(profileKey(uid), profile);
      return queryClient.invalidateQueries({ queryKey: profileKey(uid) });
    },
  });
}

// ---------------------------------------------------------------------------
// Gate
// ---------------------------------------------------------------------------

export interface GateState {
  gate: Gate;
  /** Set when the profile failed to load (gate stays 'loading'). */
  error: Error | null;
  retry: () => void;
}

export function useGate(): GateState {
  const { session, loading } = useSession();
  const profile = useProfile();
  const failed = !!session && profile.isError && profile.data === undefined;
  const gate = resolveGate({
    sessionLoading: loading,
    session,
    profileLoading: !!session && (profile.isPending || failed),
    profile: profile.data,
  });
  return { gate, error: failed ? profile.error : null, retry: () => void profile.refetch() };
}

// ---------------------------------------------------------------------------
// Username
// ---------------------------------------------------------------------------

/** Calls the `set_username` RPC. Returns the stored (lowercase) name; throws a friendly Error. */
export async function setUsername(name: string): Promise<string> {
  const { data, error } = await getSupabase().rpc('set_username', { name });
  if (error) {
    if (error.code === '23505') throw new Error('That username is taken. Try another.');
    if (error.code === '22023') {
      throw new Error('Usernames are 3–20 characters: letters, numbers, _ and .');
    }
    if (error.code === '42501') throw new Error('Please sign in again.');
    throw new Error("Couldn't save your username. Please try again.");
  }
  return data;
}

export function useSetUsername() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  return useMutation({
    mutationFn: setUsername,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKey(session?.user.id) }),
  });
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export const USERNAME_DEBOUNCE_MS = 400;

export type UsernameStatus = 'idle' | 'invalid' | 'checking' | 'available' | 'taken' | 'error';

export interface UsernameAvailability {
  status: UsernameStatus;
  /** Format error for 'invalid'. */
  message?: string;
  /** Normalised name, when the format is valid. */
  value?: string;
}

/** Live availability of `name`: debounced 400 ms, and only queried when the format is valid. */
export function useUsernameAvailable(name: string): UsernameAvailability {
  const debounced = useDebouncedValue(name, USERNAME_DEBOUNCE_MS);
  const now = checkUsername(name);
  const later = checkUsername(debounced);
  const settled = debounced === name;
  const query = useQuery({
    queryKey: ['username-available', later.ok ? later.value : null],
    enabled: later.ok && settled,
    staleTime: 10_000,
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('username_available', {
        name: later.ok ? later.value : '',
      });
      if (error) throw new Error(error.message);
      return data;
    },
  });

  if (name.trim() === '') return { status: 'idle' };
  if (!now.ok) return { status: 'invalid', message: now.message };
  if (!settled || query.isFetching || query.isPending)
    return { status: 'checking', value: now.value };
  if (query.isError) return { status: 'error', value: now.value };
  return { status: query.data ? 'available' : 'taken', value: now.value };
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

/** Saves every onboarding answer plus `onboarded_at` in one profile update. */
export function useFinishOnboarding() {
  const update = useUpdateProfile();
  return useMutation({
    mutationFn: async () => {
      const now = new Date();
      const patch = onboardingToProfileUpdate(
        selectOnboardingAnswers(useOnboardingStore.getState()),
        { nowIso: now.toISOString(), currentYear: now.getFullYear() },
      );
      return update.mutateAsync(patch);
    },
    // The answers are not reset here: the last step would then redirect to step 1 while the gate
    // moves on. They are cleared on sign-out (AuthProvider).
  });
}

// ---------------------------------------------------------------------------
// Theme ↔ profile sync (keeps src/theme free of Supabase).
// ---------------------------------------------------------------------------

const MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];

function profileTheme(p: Profile): { themeId: ThemeId; mode: ThemeMode } | null {
  if (!THEME_IDS.includes(p.theme_id as ThemeId)) return null;
  if (!MODES.includes(p.theme_mode as ThemeMode)) return null;
  return { themeId: p.theme_id as ThemeId, mode: p.theme_mode as ThemeMode };
}

/**
 * Applies the profile's theme to the theme store once per signed-in user, then writes later
 * theme changes (e.g. from Settings) back to the profile. Mount once, under AuthProvider.
 */
export function useThemeProfileSync(): void {
  const { session } = useSession();
  const uid = session?.user.id;
  const { data: profile } = useProfile();
  const { mutate } = useUpdateProfile();

  const appliedFor = useRef<string | null>(null);
  const saved = useRef<{ themeId: string; mode: string } | null>(null);
  const mutateRef = useRef(mutate);

  useEffect(() => {
    mutateRef.current = mutate;
  }, [mutate]);

  // Profile → store, once per user (after the persisted store has rehydrated).
  useEffect(() => {
    if (!profile) return;
    saved.current = { themeId: profile.theme_id, mode: profile.theme_mode };
    if (appliedFor.current === profile.id) return;
    const apply = () => {
      appliedFor.current = profile.id;
      const theme = profileTheme(profile);
      if (theme) useThemeStore.setState(theme);
    };
    if (useThemeStore.persist.hasHydrated()) {
      apply();
      return;
    }
    return useThemeStore.persist.onFinishHydration(apply);
  }, [profile]);

  // Store → profile, for changes made after the profile was applied.
  useEffect(() => {
    if (!uid) {
      appliedFor.current = null;
      saved.current = null;
      return;
    }
    return useThemeStore.subscribe((s) => {
      if (appliedFor.current !== uid) return;
      const last = saved.current;
      if (last && last.themeId === s.themeId && last.mode === s.mode) return;
      saved.current = { themeId: s.themeId, mode: s.mode };
      mutateRef.current({ theme_id: s.themeId, theme_mode: s.mode });
    });
  }, [uid]);
}
