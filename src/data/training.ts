// Training data hooks: exercises, weekly plan, routines, sessions (SPEC §5, §6).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { addDays, toDayNumber } from '@/domain/dates';
import {
  planWeek,
  programById,
  type EquipmentTier,
  type ExerciseLite,
  type Goal,
  type Program,
  type TrainingLevel,
  type WeekPlan,
} from '@/domain/training';
import { exerciseMedia, thumbnailPath, type ExerciseMedia } from '@/domain/training/media';
import type { FinishPayload } from '@/domain/training/session';

import { useSession } from './auth';
import { usePhaseForState } from './cyclePhase';
import { invalidateDayLog } from './dayLog';
import type { Tables } from './database.types';
import { useProfile, useUpdateProfile } from './profile';
import { getSupabase } from './supabase';
import { todayIso } from './today';

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/** Today's local calendar date (`YYYY-MM-DD`). */
export function todayLocalIso(): string {
  return todayIso();
}

/** Monday of the week containing `iso` (1970-01-01, day 0, was a Thursday). */
export function mondayOf(iso: string): string {
  const dn = toDayNumber(iso);
  const dow = (((dn + 3) % 7) + 7) % 7; // Monday = 0
  return addDays(iso, -dow);
}

// ---------------------------------------------------------------------------
// Exercises
// ---------------------------------------------------------------------------

export type ExerciseMeasure = 'reps' | 'time';

export type ExerciseListItem = ExerciseLite & {
  id: string;
  /** How sets are logged: weight × reps, or a held time. */
  measure: ExerciseMeasure;
  /** List thumbnail: the 3D illustration's first frame when there is one, else the photo. */
  imageStart: string | null;
};

export type ExerciseDetail = ExerciseListItem & {
  imageEnd: string | null;
  /** Pictures to show: 3D illustrations when present, else the dataset photos. */
  media: ExerciseMedia;
  mechanic: string | null;
  force: string | null;
  instructions: string[];
  formCues: string[];
  commonMistakes: string[];
};

const LIGHT_COLUMNS =
  'id, slug, name, primary_muscles, secondary_muscles, equipment, level, category, measure, image_start, illustration_start';

type LightRow = Pick<
  Tables<'exercises'>,
  | 'id'
  | 'slug'
  | 'name'
  | 'primary_muscles'
  | 'secondary_muscles'
  | 'equipment'
  | 'level'
  | 'category'
  | 'measure'
  | 'image_start'
  | 'illustration_start'
>;

function toListItem(row: LightRow): ExerciseListItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    primaryMuscles: row.primary_muscles ?? [],
    secondaryMuscles: row.secondary_muscles ?? [],
    equipment: row.equipment,
    level: row.level ?? 'beginner',
    category: row.category ?? '',
    measure: row.measure === 'time' ? 'time' : 'reps',
    imageStart: thumbnailPath({
      imageStart: row.image_start,
      illustrationStart: row.illustration_start,
    }),
  };
}

export const exercisesKey = ['exercises'] as const;

/** Every exercise (~887), light columns only, sorted by name. Cached for the app's lifetime. */
export function useExercises() {
  const { session } = useSession();
  return useQuery({
    queryKey: exercisesKey,
    enabled: !!session,
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: async (): Promise<ExerciseListItem[]> => {
      const { data, error } = await getSupabase()
        .from('exercises')
        .select(LIGHT_COLUMNS)
        .order('name', { ascending: true })
        .range(0, 1999);
      if (error) throw new Error(error.message);
      return (data ?? []).map(toListItem);
    },
  });
}

/** Slug → exercise, from `useExercises`. */
export function useExerciseMap(): Map<string, ExerciseListItem> {
  const { data } = useExercises();
  return useMemo(() => new Map((data ?? []).map((e) => [e.slug, e])), [data]);
}

export function useExercise(slug: string | undefined) {
  const { session } = useSession();
  return useQuery({
    queryKey: ['exercise', slug],
    enabled: !!session && !!slug,
    staleTime: Infinity,
    queryFn: async (): Promise<ExerciseDetail | null> => {
      const { data, error } = await getSupabase()
        .from('exercises')
        .select('*')
        .eq('slug', slug!)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        ...toListItem(data),
        imageEnd: data.image_end,
        media: exerciseMedia({
          imageStart: data.image_start,
          imageEnd: data.image_end,
          illustrationStart: data.illustration_start,
          illustrationEnd: data.illustration_end,
          illustrationCredit: data.illustration_credit,
        }),
        mechanic: data.mechanic,
        force: data.force,
        instructions: data.instructions ?? [],
        formCues: data.form_cues ?? [],
        commonMistakes: data.common_mistakes ?? [],
      };
    },
  });
}

async function exerciseIdsFor(slugs: readonly string[]): Promise<Map<string, string>> {
  const unique = [...new Set(slugs)];
  if (unique.length === 0) return new Map();
  const { data, error } = await getSupabase()
    .from('exercises')
    .select('id, slug')
    .in('slug', unique);
  if (error) throw new Error(error.message);
  const ids = new Map((data ?? []).map((row) => [row.slug, row.id]));
  const missing = unique.filter((slug) => !ids.has(slug));
  if (missing.length > 0) throw new Error(`Unknown exercise: ${missing.join(', ')}`);
  return ids;
}

// ---------------------------------------------------------------------------
// Training preferences + weekly plan
// ---------------------------------------------------------------------------

export const TRAINING_LEVELS: readonly TrainingLevel[] = ['beginner', 'intermediate'];
export const EQUIPMENT_TIERS: readonly EquipmentTier[] = ['full_gym', 'dumbbells', 'bodyweight'];
const GOALS: readonly Goal[] = ['lose', 'maintain', 'gain'];

export type TrainingPrefs = {
  daysPerWeek: number;
  level: TrainingLevel;
  equipment: EquipmentTier;
  goal: Goal;
  /** Warm-up card before each workout (default on). */
  includeWarmup: boolean;
  /** The premade program the week follows; null for generated weeks (unknown ids count as none). */
  activeProgram: Program | null;
  /** When the active program was started (`YYYY-MM-DD`). */
  programStartedOn: string | null;
};

export function useTrainingPrefs(): TrainingPrefs | null {
  const { data: profile } = useProfile();
  return useMemo(() => {
    if (!profile) return null;
    const days = profile.training_days_per_week;
    return {
      daysPerWeek: Number.isInteger(days) && days! >= 0 && days! <= 7 ? days! : 3,
      level: TRAINING_LEVELS.includes(profile.training_level as TrainingLevel)
        ? (profile.training_level as TrainingLevel)
        : 'beginner',
      equipment: EQUIPMENT_TIERS.includes(profile.training_equipment as EquipmentTier)
        ? (profile.training_equipment as EquipmentTier)
        : 'full_gym',
      goal: GOALS.includes(profile.goal as Goal) ? (profile.goal as Goal) : 'maintain',
      includeWarmup: profile.include_warmup ?? true,
      activeProgram: programById(profile.active_program_id) ?? null,
      programStartedOn: profile.active_program_started_on ?? null,
    };
  }, [profile]);
}

/** FNV-1a 32-bit hash: a stable seed per user and week. */
function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export type WeekPlanState = {
  plan: WeekPlan | null;
  isLoading: boolean;
  prefs: TrainingPrefs | null;
};

/**
 * The plan for the week starting `weekStart` (a Monday): the active program's days from the week
 * it was started, else the generated plan (stable per user + week). Cycle-phase adjustments apply
 * to both.
 */
export function useWeekPlan(weekStart: string): WeekPlanState {
  const { session } = useSession();
  const uid = session?.user.id;
  const prefs = useTrainingPrefs();
  const { phaseFor, isLoading: phaseLoading } = usePhaseForState();
  const plan = useMemo(() => {
    if (!prefs || !uid || phaseLoading) return null;
    return planWeek({
      program: prefs.activeProgram,
      startedOn: prefs.programStartedOn,
      weekStart,
      daysPerWeek: prefs.daysPerWeek,
      level: prefs.level,
      equipment: prefs.equipment,
      goal: prefs.goal,
      phaseFor,
      seed: hashSeed(`${uid}:${weekStart}`),
    });
  }, [prefs, uid, phaseLoading, phaseFor, weekStart]);
  return { plan, isLoading: !plan && (!prefs || phaseLoading), prefs };
}

// ---------------------------------------------------------------------------
// Routines
// ---------------------------------------------------------------------------

export type RoutineSummary = {
  id: string;
  name: string;
  source: string;
  dayLabel: string | null;
  exerciseCount: number;
  updatedAt: string;
};

export type RoutineExerciseInput = {
  slug: string;
  targetSets: number | null;
  targetReps: number | null;
  restSeconds: number | null;
  /** Target hold per set for timed exercises. */
  targetSeconds: number | null;
};

export type Routine = {
  id: string;
  name: string;
  source: 'custom' | 'suggested';
  dayLabel: string | null;
  exercises: RoutineExerciseInput[];
};

export type RoutineInput = Omit<Routine, 'id'> & { id?: string };

export const routinesKey = (uid: string | undefined) => ['routines', uid] as const;

export function useRoutines() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: routinesKey(uid),
    enabled: !!uid,
    queryFn: async (): Promise<RoutineSummary[]> => {
      const { data, error } = await getSupabase()
        .from('routines')
        .select('id, name, source, day_label, updated_at, routine_exercises(count)')
        .order('updated_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        source: row.source,
        dayLabel: row.day_label,
        exerciseCount: row.routine_exercises?.[0]?.count ?? 0,
        updatedAt: row.updated_at,
      }));
    },
  });
}

/** One routine with its exercises in order, or null when it doesn't exist (or isn't yours). */
export async function fetchRoutine(id: string): Promise<Routine | null> {
  const { data, error } = await getSupabase()
    .from('routines')
    .select(
      'id, name, source, day_label, routine_exercises(position, target_sets, target_reps, rest_seconds, target_seconds, exercises(slug))',
    )
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const rows = [...(data.routine_exercises ?? [])].sort((a, b) => a.position - b.position);
  return {
    id: data.id,
    name: data.name,
    source: data.source === 'suggested' ? 'suggested' : 'custom',
    dayLabel: data.day_label,
    exercises: rows.flatMap((row) =>
      row.exercises
        ? [
            {
              slug: row.exercises.slug,
              targetSets: row.target_sets,
              targetReps: row.target_reps,
              restSeconds: row.rest_seconds,
              targetSeconds: row.target_seconds,
            },
          ]
        : [],
    ),
  };
}

export function useRoutine(id: string | undefined) {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: [...routinesKey(uid), id],
    enabled: !!uid && !!id,
    queryFn: () => fetchRoutine(id!),
  });
}

const positiveOrNull = (n: number | null) => (n && n > 0 ? Math.round(n) : null);

/** Creates or updates a routine and replaces its exercise list. Resolves to the routine id. */
async function saveRoutine(input: RoutineInput): Promise<string> {
  const supabase = getSupabase();
  const name = input.name.trim();
  if (name.length < 1 || name.length > 80)
    throw new Error('Give the routine a name (1–80 characters).');
  const ids = await exerciseIdsFor(input.exercises.map((e) => e.slug));
  const fields = { name, source: input.source, day_label: input.dayLabel };
  let routineId = input.id;
  if (routineId) {
    const { error } = await supabase.from('routines').update(fields).eq('id', routineId);
    if (error) throw new Error(error.message);
    const { error: delError } = await supabase
      .from('routine_exercises')
      .delete()
      .eq('routine_id', routineId);
    if (delError) throw new Error(delError.message);
  } else {
    const { data, error } = await supabase.from('routines').insert(fields).select('id').single();
    if (error) throw new Error(error.message);
    routineId = data.id;
  }
  if (input.exercises.length > 0) {
    const { error } = await supabase.from('routine_exercises').insert(
      input.exercises.map((e, position) => ({
        routine_id: routineId!,
        exercise_id: ids.get(e.slug)!,
        position,
        target_sets: positiveOrNull(e.targetSets),
        target_reps: positiveOrNull(e.targetReps),
        rest_seconds:
          e.restSeconds !== null && e.restSeconds >= 0 ? Math.round(e.restSeconds) : null,
        target_seconds: positiveOrNull(e.targetSeconds),
      })),
    );
    if (error) throw new Error(error.message);
  }
  return routineId!;
}

/** Creates or updates a routine and replaces its exercise list. Resolves to the routine id. */
export function useSaveRoutine() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const uid = session?.user.id;
  return useMutation({
    mutationFn: async (input: RoutineInput): Promise<string> => {
      if (!uid) throw new Error('Not signed in.');
      return saveRoutine(input);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: routinesKey(uid) }),
  });
}

/** Routine inputs for each day of a program, named "<Program> · <Day>". */
export function programRoutines(program: Program): RoutineInput[] {
  return program.days.map((day) => ({
    name: `${program.name} · ${day.title}`.slice(0, 80),
    source: 'suggested',
    dayLabel: day.title,
    exercises: day.exercises.map((e) => ({
      slug: e.slug,
      targetSets: e.sets,
      targetReps:
        e.seconds !== undefined
          ? null
          : typeof e.reps === 'number'
            ? e.reps
            : (e.reps?.[0] ?? null),
      restSeconds: e.restSeconds,
      targetSeconds: e.seconds ?? null,
    })),
  }));
}

/** Copies every day of a program into the user's routines. Resolves to the new routine ids. */
export function useSaveProgramRoutines() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const uid = session?.user.id;
  return useMutation({
    mutationFn: async (program: Program): Promise<string[]> => {
      if (!uid) throw new Error('Not signed in.');
      const ids: string[] = [];
      for (const input of programRoutines(program)) ids.push(await saveRoutine(input));
      return ids;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: routinesKey(uid) }),
  });
}

/** Sets (or, with null, stops) the program the weekly plan follows; it starts on `today`. */
export function useSetActiveProgram() {
  const update = useUpdateProfile();
  return {
    ...update,
    start: (program: Program, today: string, options?: { onSuccess?: () => void }) =>
      update.mutate(
        { active_program_id: program.id, active_program_started_on: today },
        { onSuccess: options?.onSuccess },
      ),
    stop: (options?: { onSuccess?: () => void }) =>
      update.mutate(
        { active_program_id: null, active_program_started_on: null },
        { onSuccess: options?.onSuccess },
      ),
  };
}

export function useDeleteRoutine() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const uid = session?.user.id;
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await getSupabase().from('routines').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: routinesKey(uid) }),
  });
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export const sessionsKey = (uid: string | undefined) => ['workout-sessions', uid] as const;

/** Saves a finished session and its completed sets. Resolves to the session id. */
export function useSaveSession() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const uid = session?.user.id;
  return useMutation({
    mutationFn: async (payload: FinishPayload): Promise<string> => {
      if (!uid) throw new Error('Not signed in.');
      const supabase = getSupabase();
      const ids = await exerciseIdsFor(payload.sets.map((s) => s.slug));
      const { data, error } = await supabase
        .from('workout_sessions')
        .insert({
          date: payload.date,
          started_at: payload.startedAt,
          finished_at: payload.finishedAt,
          routine_id: payload.routineId,
          title: payload.title.slice(0, 80) || null,
        })
        .select('id')
        .single();
      if (error) throw new Error(error.message);
      if (payload.sets.length > 0) {
        const { error: setsError } = await supabase.from('workout_sets').insert(
          payload.sets.map((s) => ({
            session_id: data.id,
            exercise_id: ids.get(s.slug)!,
            set_index: s.setIndex,
            weight_kg: s.weightKg,
            reps: s.reps,
            duration_seconds: s.durationSeconds ?? null,
            completed: s.completed,
          })),
        );
        if (setsError) {
          // Don't leave a session without its sets; the caller can retry the whole save.
          await supabase.from('workout_sessions').delete().eq('id', data.id);
          throw new Error(setsError.message);
        }
      }
      return data.id;
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: sessionsKey(uid) }),
        invalidateDayLog(queryClient, uid),
      ]),
  });
}

export type SessionHistoryItem = {
  id: string;
  date: string;
  title: string;
  startedAt: string;
  finishedAt: string;
  durationSeconds: number;
  setCount: number;
};

function sessionTitle(title: string | null, routineName: string | null | undefined): string {
  return title || routineName || 'Workout';
}

/** Finished sessions, newest first. */
export function useSessionHistory() {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: [...sessionsKey(uid), 'history'],
    enabled: !!uid,
    queryFn: async (): Promise<SessionHistoryItem[]> => {
      const { data, error } = await getSupabase()
        .from('workout_sessions')
        .select('id, date, title, started_at, finished_at, routines(name), workout_sets(count)')
        .eq('user_id', uid!)
        .not('finished_at', 'is', null)
        .order('started_at', { ascending: false })
        .limit(200);
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => ({
        id: row.id,
        date: row.date,
        title: sessionTitle(row.title, row.routines?.name),
        startedAt: row.started_at,
        finishedAt: row.finished_at!,
        durationSeconds: Math.max(
          0,
          Math.round((Date.parse(row.finished_at!) - Date.parse(row.started_at)) / 1000),
        ),
        setCount: row.workout_sets?.[0]?.count ?? 0,
      }));
    },
  });
}

export type SessionDetail = SessionHistoryItem & {
  sets: {
    slug: string;
    setIndex: number;
    weightKg: number | null;
    reps: number | null;
    durationSeconds: number | null;
  }[];
};

export function useSessionDetail(id: string | undefined) {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: [...sessionsKey(uid), 'detail', id],
    enabled: !!uid && !!id,
    queryFn: async (): Promise<SessionDetail | null> => {
      const { data, error } = await getSupabase()
        .from('workout_sessions')
        .select(
          'id, date, title, started_at, finished_at, routines(name), workout_sets(set_index, weight_kg, reps, duration_seconds, completed, created_at, exercises(slug))',
        )
        .eq('id', id!)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      const finishedAt = data.finished_at ?? data.started_at;
      const sets = (data.workout_sets ?? [])
        .filter((s) => s.completed && s.exercises)
        .sort((a, b) =>
          a.created_at === b.created_at
            ? a.set_index - b.set_index
            : a.created_at < b.created_at
              ? -1
              : 1,
        )
        .map((s) => ({
          slug: s.exercises!.slug,
          setIndex: s.set_index,
          weightKg: s.weight_kg,
          reps: s.reps,
          durationSeconds: s.duration_seconds,
        }));
      return {
        id: data.id,
        date: data.date,
        title: sessionTitle(data.title, data.routines?.name),
        startedAt: data.started_at,
        finishedAt,
        durationSeconds: Math.max(
          0,
          Math.round((Date.parse(finishedAt) - Date.parse(data.started_at)) / 1000),
        ),
        setCount: sets.length,
        sets,
      };
    },
  });
}

/** Dates (`YYYY-MM-DD`) in [from, to] with at least one finished session. */
export function useFinishedDates(from: string, to: string) {
  const { session } = useSession();
  const uid = session?.user.id;
  return useQuery({
    queryKey: [...sessionsKey(uid), 'dates', from, to],
    enabled: !!uid,
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await getSupabase()
        .from('workout_sessions')
        .select('date')
        .eq('user_id', uid!)
        .not('finished_at', 'is', null)
        .gte('date', from)
        .lte('date', to);
      if (error) throw new Error(error.message);
      return new Set((data ?? []).map((row) => row.date));
    },
  });
}

export type PrevSet = {
  weightKg: number | null;
  reps: number | null;
  durationSeconds?: number | null;
};

/**
 * For each slug, the completed sets of the most recent finished session that included it,
 * indexed by set order ("PREV" column).
 */
export function useLastSetsFor(slugs: readonly string[]) {
  const { session } = useSession();
  const uid = session?.user.id;
  const key = [...new Set(slugs)].sort();
  return useQuery({
    queryKey: [...sessionsKey(uid), 'last-sets', key],
    enabled: !!uid && key.length > 0,
    queryFn: async (): Promise<Record<string, PrevSet[]>> => {
      const { data, error } = await getSupabase()
        .from('workout_sets')
        .select(
          'session_id, set_index, weight_kg, reps, duration_seconds, created_at, exercises!inner(slug), workout_sessions!inner(user_id, finished_at)',
        )
        .in('exercises.slug', key)
        .eq('workout_sessions.user_id', uid!)
        .not('workout_sessions.finished_at', 'is', null)
        .eq('completed', true)
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw new Error(error.message);
      const latestSession = new Map<string, string>();
      const rows = new Map<string, { index: number; set: PrevSet }[]>();
      for (const row of data ?? []) {
        const slug = row.exercises.slug;
        if (!latestSession.has(slug)) latestSession.set(slug, row.session_id);
        if (row.session_id !== latestSession.get(slug)) continue;
        const list = rows.get(slug) ?? [];
        list.push({
          index: row.set_index,
          set: { weightKg: row.weight_kg, reps: row.reps, durationSeconds: row.duration_seconds },
        });
        rows.set(slug, list);
      }
      const out: Record<string, PrevSet[]> = {};
      for (const [slug, list] of rows) {
        out[slug] = list.sort((a, b) => a.index - b.index).map((entry) => entry.set);
      }
      return out;
    },
  });
}

// ---------------------------------------------------------------------------
// Re-exports for screens
// ---------------------------------------------------------------------------

export type { WeekPlan };
