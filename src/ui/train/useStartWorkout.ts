import { useRouter } from 'expo-router';

import { useActiveSession, useSession, useWorkoutStore } from '@/data';
import type { StartInput } from '@/domain/training/session';

/**
 * Starts a workout and opens the live session (Train and Today share this path). With a session
 * already in progress it just resumes that one.
 */
export function useStartWorkout(): (input: StartInput) => void {
  const router = useRouter();
  const { session: auth } = useSession();
  const active = useActiveSession();
  const start = useWorkoutStore((s) => s.start);
  return (input: StartInput) => {
    if (!auth) return;
    if (!active) start(input, auth.user.id);
    router.push('/workout/session');
  };
}
