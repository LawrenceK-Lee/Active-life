import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { useOnboardingStore } from './onboardingStore';
import { getSupabase, type TypedSupabaseClient } from './supabase';

export interface SessionState {
  session: Session | null;
  loading: boolean;
}

const SessionContext = createContext<SessionState | null>(null);

function tryGetSupabase(): TypedSupabaseClient | null {
  try {
    return getSupabase();
  } catch (e) {
    console.warn(e instanceof Error ? e.message : e);
    return null;
  }
}

/** Tracks the Supabase auth session. Mount once, inside QueryClientProvider. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [supabase] = useState(tryGetSupabase);
  // Without a configured client there is no session to wait for.
  const [state, setState] = useState<SessionState>({ session: null, loading: !!supabase });

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setState({ session: data.session, loading: false });
      })
      .catch(() => {
        if (active) setState({ session: null, loading: false });
      });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setState({ session, loading: false });
      if (event === 'SIGNED_OUT') {
        queryClient.removeQueries();
        useOnboardingStore.getState().reset();
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [supabase, queryClient]);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <AuthProvider>');
  return ctx;
}

// ---------------------------------------------------------------------------
// Auth helpers. Each throws an Error with a user-facing message on failure.
// ---------------------------------------------------------------------------

function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Wrong email or password.';
  if (m.includes('already registered')) return 'An account with this email already exists.';
  if (
    (m.includes('token') || m.includes('otp')) &&
    (m.includes('expired') || m.includes('invalid'))
  ) {
    return 'That code is wrong or has expired.';
  }
  if (m.includes('rate limit') || m.includes('security purposes')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (m.includes('network') || m.includes('fetch')) {
    return "Can't reach the server. Check your connection.";
  }
  return message;
}

function fail(error: { message: string } | null): void {
  if (error) throw new Error(friendlyAuthError(error.message));
}

/** Returns true when a session started straight away (false when email confirmation is needed). */
export async function signUpWithPassword(email: string, password: string): Promise<boolean> {
  const { data, error } = await getSupabase().auth.signUp({ email: email.trim(), password });
  fail(error);
  return !!data.session;
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  fail(error);
}

/** Emails a 6-digit sign-in code (creates the account if it doesn't exist). */
export async function sendEmailCode(email: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true },
  });
  fail(error);
}

export async function verifyEmailCode(email: string, token: string): Promise<void> {
  const { error } = await getSupabase().auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'email',
  });
  fail(error);
}

/** Confirms a new account with the 6-digit code from the sign-up email (starts a session). */
export async function verifySignUpCode(email: string, token: string): Promise<void> {
  const { error } = await getSupabase().auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'signup',
  });
  fail(error);
}

/** Sends the sign-up confirmation email (with its code) again. */
export async function resendSignUpCode(email: string): Promise<void> {
  const { error } = await getSupabase().auth.resend({ type: 'signup', email: email.trim() });
  fail(error);
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut();
  fail(error);
}
