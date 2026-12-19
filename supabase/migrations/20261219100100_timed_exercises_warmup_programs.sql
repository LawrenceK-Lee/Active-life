-- Timed (hold) exercises, the warm-up preference and the active premade program.

-- exercises.measure: how a set is logged. 'reps' = weight × reps, 'time' = a held duration.
alter table public.exercises
  add column measure text not null default 'reps'
    constraint exercises_measure_check check (measure in ('reps', 'time'));

-- Target hold time per set for timed exercises in a routine.
alter table public.routine_exercises
  add column target_seconds int
    constraint routine_exercises_target_seconds_check
      check (target_seconds is null or target_seconds >= 0);

-- Seconds held for a timed set.
alter table public.workout_sets
  add column duration_seconds int
    constraint workout_sets_duration_seconds_check
      check (duration_seconds is null or duration_seconds >= 0);

-- Training preferences: warm-up before each workout (default on) and the premade program the
-- weekly plan follows. Program ids are validated against the in-app catalogue
-- (src/domain/training/programs.ts), not here, so programs can change without a migration.
alter table public.profiles
  add column include_warmup boolean not null default true,
  add column active_program_id text
    constraint profiles_active_program_id_check
      check (active_program_id is null or active_program_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  add column active_program_started_on date;
