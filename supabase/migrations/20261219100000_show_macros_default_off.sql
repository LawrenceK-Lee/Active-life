-- Macros are hidden by default for new profiles. Existing rows keep their current value.
alter table public.profiles alter column show_macros set default false;
