import { useRouter } from 'expo-router';

import {
  useActiveSession,
  useExerciseMap,
  usePhaseFor,
  useSession,
  useTrainingPrefs,
  useWorkoutStore,
} from '@/data';
import { buildWarmup } from '@/domain/training';
import type { StartInput } from '@/domain/training/session';

/**
 * Adds the warm-up to a start input when the user has "Include warm-up" on: moves for the
 * workout's muscles and the user's equipment, low impact on menstrual days. Every start path
 * (Train, Today, routines, programs) goes through this.
 */
export function useWithWarmup(): (input: StartInput) => StartInput {
  const prefs = useTrainingPrefs();
  const exercises = useExerciseMap();
  const phaseFor = usePhaseFor();
  return (input: StartInput) => {
    if (!prefs?.includeWarmup || input.warmup) return input;
    const list = input.exercises.flatMap((e) => {
      const exercise = exercises.get(e.slug);
      return exercise ? [exercise] : [];
    });
    const level = prefs.activeProgram?.level === 'advanced' ? 'advanced' : prefs.level;
    const warmup = buildWarmup(list, {
      equipment: prefs.equipment,
      level,
      lowImpact: phaseFor?.(input.date) === 'menstrual',
    });
    return { ...input, warmup };
  };
}

/**
 * Starts a workout (with its warm-up) and opens the live session (Train and Today share this
 * path). With a session already in progress it just resumes that one.
 */
export function useStartWorkout(): (input: StartInput) => void {
  const router = useRouter();
  const { session: auth } = useSession();
  const active = useActiveSession();
  const start = useWorkoutStore((s) => s.start);
  const withWarmup = useWithWarmup();
  return (input: StartInput) => {
    if (!auth) return;
    if (!active) start(withWarmup(input), auth.user.id);
    router.push('/workout/session');
  };
}
