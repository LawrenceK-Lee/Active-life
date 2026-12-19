# scripts

Dataset import scripts (exercises, CoFID, AFCD). See docs/SPEC.md §4.

## Exercises (free-exercise-db)

Source: [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db), public domain
(Unlicense). Raw downloads are cached in `data/raw/free-exercise-db/` (gitignored).
Shared helpers live in `scripts/lib/free-exercise-db.mjs`.

### Order

```sh
node scripts/import-exercises.mjs          # 1. regenerate supabase/seed/02_exercises.sql
npx supabase db reset                      # 2. apply migrations (incl. exercise-images bucket) + seeds
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
  node scripts/upload-exercise-images.mjs  # 3. upload images to the bucket
```

### `import-exercises.mjs [--refresh]`

- Downloads `dist/exercises.json` (uses the cached copy unless `--refresh`).
- Writes `supabase/seed/02_exercises.sql`: one upsert per 500 rows, sorted by slug, deterministic.
  `on conflict (slug)` updates every column **except** `form_cues` / `common_mistakes`, so the
  form-guide seed is never clobbered.
- `measure` is `time` for holds (static stretches except `superman` / `lower_back_curl`, plus
  `plank`, `side_bridge`, isometric holds, balance holds: see `measureFor()` in the script) and
  `reps` for everything else. Timed sets log `workout_sets.duration_seconds` instead of weight × reps.
- `slug` is the dataset id **lowercased** (e.g. `3_4_Sit-Up` → `3_4_sit-up`) because
  `exercises.slug` must match `^[a-z0-9][a-z0-9_-]*$`.
- `image_start` / `image_end` are storage object paths (`<slug>/0.jpg`, `<slug>/1.jpg`) in the
  `exercise-images` bucket, or null when the dataset has no images. Build URLs with
  `exerciseImageUrl()` from `src/data/exerciseImages.ts`.
- Needs no env vars.

### `upload-exercise-images.mjs [--limit N] [--refresh]`

- Env vars:
  - `SUPABASE_URL`: locally the `API_URL` from `npx supabase status`; in production the
    project URL from the dashboard (Project Settings > API).
  - `SUPABASE_SERVICE_ROLE_KEY`: locally the `SERVICE_ROLE_KEY` from `npx supabase status`; in
    production the service role key from the dashboard (Project Settings > API keys). Never ship
    it in the app or in `EXPO_PUBLIC_*`.
- Downloads each image from GitHub (cached in `data/raw/free-exercise-db/images/`) and uploads it
  to `exercise-images/<slug>/<n>.jpg` (`upsert: true`, `image/jpeg`). Concurrency 8, retries
  with backoff, progress line.
- Skips images already in the bucket (one list call per exercise), so re-runs are cheap.
- `--limit N` processes only the first N exercises by slug (up to 2N images).
- 1746 images in total; a full local run takes a few minutes.
- If images go missing after `npx supabase db reset`, re-run the upload (it skips what is there).

Git Bash one-liner for local:

```sh
eval "$(npx supabase status -o env | grep -E '^(API_URL|SERVICE_ROLE_KEY)=')"
SUPABASE_URL=$API_URL SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY node scripts/upload-exercise-images.mjs
```

## Form guides

`supabase/seed/form_guides.json` holds our own form cues and common mistakes, keyed by exercise
slug. It covers every slug in `CORE_SLUGS` (`src/domain/training/catalog.ts`, checked by
`src/__tests__/form-guides.test.ts`) plus a few popular extras.

```sh
node scripts/import-form-guides.mjs   # regenerate supabase/seed/03_form_guides.sql
npx supabase db reset                 # seeds run in name order, so 03 runs after 02
```

### `import-form-guides.mjs`

- Validates the JSON and exits non-zero on any problem: every slug must exist in
  `02_exercises.sql`; 3–5 `form_cues` and 2–4 `common_mistakes`; each bullet at most 12 words,
  plain ASCII (en dash allowed), no duplicates within an exercise.
- Writes one `update public.exercises set form_cues = …, common_mistakes = … where slug = …;`
  per exercise, sorted by slug, deterministic. Needs no env vars.
- Edit the JSON, never the generated SQL. Wording rules: short imperative cues, concrete
  mistakes, British spelling, no medical claims.

## Custom exercises (mat Pilates + warm-up moves)

`supabase/seed/custom_exercises.json` holds our own exercises: classical mat Pilates moves
(`category: "pilates"`, `equipment: "mat"`) and the warm-up moves the dataset lacks
(`category: "warmup"`, `equipment: "body only"`). Own wording, generic exercise names, no images
(`image_start` / `image_end` are null, so the app shows no picture row).

```sh
node scripts/import-custom-exercises.mjs   # regenerate supabase/seed/04_custom_exercises.sql
npx supabase db query -f supabase/seed/04_custom_exercises.sql   # apply locally without a reset
```

### `import-custom-exercises.mjs`

- Validates the JSON and exits non-zero on any problem: slug format, unique, and **not** a
  free-exercise-db slug; `category` pilates/warmup; `equipment` mat / body only / bands; `level`
  beginner/intermediate/expert; `measure` reps/time; muscles from the dataset vocabulary
  (`DATASET_MUSCLES` in `src/domain/training/muscles.ts`, imported directly, so Node ≥ 22.18 or
  ≥ 23.6); 3–8 instruction steps (≤ 35 words), 3–5 `form_cues` and 2–4 `common_mistakes`
  (≤ 12 words), plain ASCII (en dash allowed), no duplicates.
- Writes one idempotent upsert (`on conflict (slug) do update … where … is distinct from …`),
  sorted by slug, deterministic. Unlike 02, it owns `form_cues` / `common_mistakes` for its rows.
- Same wording rules as the form guides: short imperative cues, concrete mistakes, British
  spelling, no medical claims. Edit the JSON, never the generated SQL.

## Foods (CoFID, AFCD, CNF) → `foods_cache`

Bulk nutrition datasets for the `nutrition-lookup` Edge Function. GB is served from CoFID, AU/NZ
from AFCD and CA from the Canadian Nutrient File. Sources, licences and attribution are in
`supabase/functions/nutrition-lookup/SOURCES.md`. Downloads are cached in `data/raw/<source>/`
(gitignored); no dataset files are committed.

```sh
eval "$(npx supabase status -o env | grep -E '^(API_URL|SERVICE_ROLE_KEY)=')"
export SUPABASE_URL=$API_URL SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY
node scripts/import-foods-cofid.mjs   # CoFID 2021, 2,887 foods (GB)
node scripts/import-foods-afcd.mjs    # AFCD Release 3, 1,588 foods (AU, NZ)
node scripts/import-foods-cnf.mjs     # CNF 2026, 5,993 foods (CA)
```

- Options: `--refresh` re-downloads the source files, `--dry-run` parses and prints a sample
  without writing.
- Needs Node ≥ 22.18 or ≥ 23.6. The scripts import the TypeScript normalisers from
  `supabase/functions/_shared/nutrition/` directly (Node strips the types, no build step). Node
  prints an `ExperimentalWarning`; add
  `--disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON` to
  silence it.
- Env vars: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, as for `upload-exercise-images.mjs`.
  `foods_cache` is written only by the service role.
- Idempotent: rows are upserted on `(provider, provider_food_id)` in batches of 500. Re-runs
  update the same rows and print the before/after counts. Rows that are no longer in a dataset are
  not deleted.
- xlsx files are read with `read-excel-file` (devDependency). CNF CSVs use the dependency-free
  reader in `_shared/nutrition/csv.ts`.
- `npx supabase db reset` empties `foods_cache`, so re-run the imports afterwards. Remote:
  run the scripts with the production URL and service role key.
- Shared helpers (download cache, admin client, upsert, counts) live in `scripts/lib/foods-import.mjs`.
