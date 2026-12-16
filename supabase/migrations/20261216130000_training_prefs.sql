-- Training preferences on profiles, used by the weekly split generator (src/domain/training).
alter table public.profiles
  add column training_level text not null default 'beginner'
    constraint profiles_training_level_check check (training_level in ('beginner', 'intermediate')),
  add column training_equipment text not null default 'full_gym'
    constraint profiles_training_equipment_check
      check (training_equipment in ('full_gym', 'dumbbells', 'bodyweight'));
