-- Display title for a finished session (e.g. the suggested day's "Upper A" or a routine name),
-- shown in History. Nullable: older rows and free-form sessions may have none.
alter table public.workout_sessions
  add column title text
    constraint workout_sessions_title_check check (title is null or char_length(title) <= 80);
