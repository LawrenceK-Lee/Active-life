// Settings → Delete account: calls the delete-account Edge Function, then wipes everything this
// device holds for the user and signs out, so the gates return to sign-in.
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { DEFAULT_THEME, useThemeStore } from '@/theme';

import { useExercisePick } from './exercisePick';
import { useOnboardingStore } from './onboardingStore';
import { getSupabase } from './supabase';
import { useWorkoutStore } from './workoutSession';

export const DELETE_ACCOUNT_ERROR =
  'Couldn’t delete your account. Check your connection and try again.';

/**
 * Resets every store this app keeps on the device (persisted and in memory) to its defaults and
 * removes the persisted copies: the active workout session, the theme, onboarding answers, the
 * exercise pick handoff. The Supabase session itself is removed by signOut.
 */
export async function clearLocalAppData(): Promise<void> {
  const workout = useWorkoutStore.getState();
  if (workout.session) workout.discard(); // also cancels a pending rest notification
  useWorkoutStore.setState({
    session: null,
    ownerId: null,
    restNotificationId: null,
    permissionAsked: false,
  });
  useThemeStore.setState(DEFAULT_THEME);
  useOnboardingStore.getState().reset();
  useExercisePick.getState().clear();
  await Promise.all([useWorkoutStore.persist.clearStorage(), useThemeStore.persist.clearStorage()]);
}

/**
 * Permanently deletes the signed-in user's account (server side: storage files, then the auth user,
 * which cascades to every row). Throws DELETE_ACCOUNT_ERROR, and changes nothing locally, when the
 * server didn't confirm. On success: local data cleared, signed out, query cache emptied.
 */
export async function deleteAccount(queryClient: QueryClient): Promise<void> {
  const supabase = getSupabase();
  let ok = false;
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean }>('delete-account', {
      method: 'POST',
    });
    if (error) console.warn('delete-account:', error.message);
    ok = !error && data?.ok === true;
  } catch (e) {
    console.warn('delete-account:', e instanceof Error ? e.message : e);
  }
  if (!ok) throw new Error(DELETE_ACCOUNT_ERROR);

  // The account is gone from here on: never surface an error, always end signed out.
  try {
    await clearLocalAppData();
  } catch (e) {
    console.warn('delete-account: local cleanup:', e instanceof Error ? e.message : e);
  }
  // Local scope: the server already revoked every session with the user.
  const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
  if (signOutError) console.warn('delete-account: sign out:', signOutError.message);
  // AuthProvider also removes queries on SIGNED_OUT; clear() drops mutations and anything left.
  queryClient.clear();
}

export function useDeleteAccount() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: () => deleteAccount(queryClient) });
}
