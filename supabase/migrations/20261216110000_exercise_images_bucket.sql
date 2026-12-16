-- Public bucket for exercise Start/End images (free-exercise-db, public domain).
-- Objects live at <exercise slug>/<n>.jpg; exercises.image_start / image_end hold those paths.
-- Uploads happen only via scripts/upload-exercise-images.mjs with the service role key
-- (which bypasses RLS), so there are no insert/update/delete policies: no client writes.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-images', 'exercise-images', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy exercise_images_select_all on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'exercise-images');
