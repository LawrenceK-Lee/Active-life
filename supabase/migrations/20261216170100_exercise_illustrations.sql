-- 3D exercise illustrations, shown instead of the free-exercise-db photos when present.
-- Files live in the exercise-images bucket under 3d/<slug>[-start|-end].<ext> and are uploaded by
-- scripts/upload-exercise-illustrations.mjs (service role). A single file per exercise (often an
-- animated loop) goes in illustration_start with illustration_end left null.

alter table public.exercises
  add column illustration_start text,
  add column illustration_end text,
  -- Shown under the image, e.g. "3D render © Studio Name, licensed". Required by most licences.
  add column illustration_credit text check (char_length(illustration_credit) <= 200);

-- 3D renders come as PNG/WebP stills or animated GIF/WebP, and loops are larger than photos.
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    file_size_limit = 10485760
where id = 'exercise-images';
