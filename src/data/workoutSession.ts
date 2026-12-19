// The active workout session: a persisted Zustand store around the pure reducer in
// src/domain/training/session.ts. Persisted to AsyncStorage so a session survives reloads and
// backgrounding; timers are derived from timestamps, never from interval counters.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  buildFinishPayload,
  sessionReducer,
  type ActiveSession,
  type ExerciseTemplate,
  type FinishPayload,
  type SessionAction,
  type SetPatch,
  type StartInput,
} from '@/domain/training/session';

import { useSession } from './auth';
import { cancelRestEnd, ensureNotificationPermission, scheduleRestEnd } from './restNotifications';

export type WorkoutStore = {
  session: ActiveSession | null;
  /** Auth user the session belongs to (another account never sees it). */
  ownerId: string | null;
  restNotificationId: string | null;
  permissionAsked: boolean;
  dispatch: (action: SessionAction) => void;
  start: (input: StartInput, ownerId: string) => void;
  addExercise: (exercise: ExerciseTemplate) => void;
  removeExercise: (key: string) => void;
  replaceExercise: (key: string, slug: string) => void;
  addSet: (key: string) => void;
  removeSet: (key: string, index: number) => void;
  updateSet: (key: string, index: number, patch: SetPatch) => void;
  toggleComplete: (key: string, index: number, fallback?: SetPatch) => void;
  startRest: (seconds: number) => void;
  adjustRest: (deltaSeconds: number) => void;
  skipRest: () => void;
  /** Starts the countdown of a timed set. */
  startSetTimer: (key: string, index: number) => void;
  /** Ends the countdown, logging the time held. */
  endSetTimer: () => void;
  cancelSetTimer: () => void;
  startWarmup: () => void;
  /** Moves past warm-up moves whose time is up. */
  advanceWarmup: () => void;
  skipWarmupMove: () => void;
  skipWarmup: () => void;
  /** The payload to save; the session stays active until `discard` (so a failed save loses nothing). */
  finish: () => FinishPayload | null;
  discard: () => void;
};

/** Injected clock, replaceable in tests. */
export const clock = { now: () => Date.now() };

export const useWorkoutStore = create<WorkoutStore>()(
  persist(
    (set, get) => {
      const dispatch = (action: SessionAction) => {
        const before = get().session;
        const after = sessionReducer(before, action);
        if (after === before) return;
        set({ session: after });
        syncRestNotification(before?.rest?.endsAt ?? null, after?.rest?.endsAt ?? null);
      };

      const syncRestNotification = (prevEndsAt: number | null, nextEndsAt: number | null) => {
        if (prevEndsAt === nextEndsAt) return;
        const oldId = get().restNotificationId;
        if (oldId) {
          set({ restNotificationId: null });
          void cancelRestEnd(oldId);
        }
        if (nextEndsAt === null) return;
        void scheduleRestEnd(nextEndsAt).then((id) => {
          if (!id) return;
          // The rest may have changed while scheduling: keep the id only if it still applies.
          if (get().session?.rest?.endsAt === nextEndsAt) set({ restNotificationId: id });
          else void cancelRestEnd(id);
        });
      };

      return {
        session: null,
        ownerId: null,
        restNotificationId: null,
        permissionAsked: false,
        dispatch,
        start: (input, ownerId) => {
          const oldId = get().restNotificationId;
          if (oldId) void cancelRestEnd(oldId);
          set({ ownerId, restNotificationId: null, session: null });
          dispatch({ type: 'start', input, now: clock.now() });
          if (!get().permissionAsked) {
            set({ permissionAsked: true });
            void ensureNotificationPermission();
          }
        },
        addExercise: (exercise) => dispatch({ type: 'addExercise', exercise }),
        removeExercise: (key) => dispatch({ type: 'removeExercise', key }),
        replaceExercise: (key, slug) => dispatch({ type: 'replaceExercise', key, slug }),
        addSet: (key) => dispatch({ type: 'addSet', key }),
        removeSet: (key, index) => dispatch({ type: 'removeSet', key, index }),
        updateSet: (key, index, patch) => dispatch({ type: 'updateSet', key, index, patch }),
        toggleComplete: (key, index, fallback) =>
          dispatch({ type: 'toggleComplete', key, index, now: clock.now(), fallback }),
        startRest: (seconds) => dispatch({ type: 'startRest', seconds, now: clock.now() }),
        adjustRest: (deltaSeconds) =>
          dispatch({ type: 'adjustRest', deltaSeconds, now: clock.now() }),
        skipRest: () => dispatch({ type: 'skipRest' }),
        startSetTimer: (key, index) =>
          dispatch({ type: 'startSetTimer', key, index, now: clock.now() }),
        endSetTimer: () => dispatch({ type: 'endSetTimer', now: clock.now() }),
        cancelSetTimer: () => dispatch({ type: 'cancelSetTimer' }),
        startWarmup: () => dispatch({ type: 'startWarmup', now: clock.now() }),
        advanceWarmup: () => dispatch({ type: 'advanceWarmup', now: clock.now() }),
        skipWarmupMove: () => dispatch({ type: 'advanceWarmup', now: clock.now(), skip: true }),
        skipWarmup: () => dispatch({ type: 'skipWarmup' }),
        finish: () => {
          const session = get().session;
          return session ? buildFinishPayload(session, clock.now()) : null;
        },
        discard: () => {
          dispatch({ type: 'discard' });
          set({ ownerId: null });
        },
      };
    },
    {
      name: 'active-life.workout-session',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        session: s.session,
        ownerId: s.ownerId,
        restNotificationId: s.restNotificationId,
        permissionAsked: s.permissionAsked,
      }),
    },
  ),
);

/** The signed-in user's active session, or null. */
export function useActiveSession(): ActiveSession | null {
  const { session: auth } = useSession();
  const session = useWorkoutStore((s) => s.session);
  const ownerId = useWorkoutStore((s) => s.ownerId);
  if (!session || !auth || ownerId !== auth.user.id) return null;
  return session;
}

/** Current time, re-rendering every `intervalMs` (display only; values come from timestamps). */
export function useNow(intervalMs = 1000, active = true): number {
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(clock.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, active]);
  return now;
}

const KEEP_AWAKE_TAG = 'active-workout';

/**
 * Keeps the screen on while `active`. Wraps expo-keep-awake with caught promises: its web
 * `deactivate` rejects when the wake lock was never granted (e.g. headless or hidden tabs).
 */
export function useWorkoutKeepAwake(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [active]);
}
