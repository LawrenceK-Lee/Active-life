#!/usr/bin/env node
// Uploads 3D exercise illustrations to the exercise-images bucket (under 3d/) and points
// exercises.illustration_start / illustration_end / illustration_credit at them. The app then
// shows these instead of the free-exercise-db photos.
//
// Only upload artwork you have a licence for (bought, commissioned or your own renders), and
// put the attribution the licence asks for in --credit.
//
// File names in --dir (exercise slug from the exercises table, any of png/webp/gif/jpg):
//   barbell_squat.gif                       one file, e.g. an animated loop → shown as "Movement"
//   barbell_squat-start.png + -end.png      two stills → shown as "Start" / "End"
//
// Usage:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/upload-exercise-illustrations.mjs \
//     --dir ./art/3d --credit "3D renders © Studio Name, used under licence" [--dry-run]
import fs from 'node:fs';
import path from 'node:path';

import { createClient } from '@supabase/supabase-js';

const BUCKET = 'exercise-images';
const PREFIX = '3d';
const TYPES = { '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const MAX_BYTES = 10 * 1024 * 1024;

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Groups files by slug: { slug: { single?, start?, end? } }. Unknown names are reported. */
export function groupFiles(names) {
  const groups = new Map();
  const ignored = [];
  for (const name of names) {
    const ext = path.extname(name).toLowerCase();
    if (!TYPES[ext]) {
      ignored.push(name);
      continue;
    }
    const base = path.basename(name, path.extname(name));
    const m = /^([a-z0-9_]+?)(?:-(start|end))?$/.exec(base);
    if (!m) {
      ignored.push(name);
      continue;
    }
    const [, slug, which] = m;
    const g = groups.get(slug) ?? {};
    g[which ?? 'single'] = name;
    groups.set(slug, g);
  }
  return { groups, ignored };
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const dir = arg('--dir');
  const credit = arg('--credit') ?? null;
  const dryRun = process.argv.includes('--dry-run');
  if (!url || !key) fail('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see scripts/upload-exercise-images.mjs).');
  if (!dir || !fs.existsSync(dir)) fail('Pass --dir with a folder of illustrations.');
  if (!credit) console.warn('No --credit given: most artwork licences require attribution.');
  if (credit && credit.length > 200) fail('--credit must be at most 200 characters.');

  const { groups, ignored } = groupFiles(fs.readdirSync(dir));
  for (const name of ignored) console.warn(`Skipping ${name}: expected <slug>.<png|webp|gif|jpg> or <slug>-start/-end.`);

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data: rows, error } = await supabase.from('exercises').select('slug').in('slug', [...groups.keys()]);
  if (error) fail(error.message);
  const known = new Set(rows.map((r) => r.slug));

  let done = 0;
  const problems = [];
  for (const [slug, g] of groups) {
    if (!known.has(slug)) {
      problems.push(`${slug}: no exercise with this slug`);
      continue;
    }
    const startFile = g.start ?? g.single;
    const endFile = g.start ? g.end : undefined;
    if (!startFile) {
      problems.push(`${slug}: has an -end file but no -start file`);
      continue;
    }
    const paths = {};
    for (const [field, file] of [['illustration_start', startFile], ['illustration_end', endFile]]) {
      if (!file) {
        paths[field] = null;
        continue;
      }
      const bytes = fs.readFileSync(path.join(dir, file));
      if (bytes.length > MAX_BYTES) {
        problems.push(`${file}: larger than 10 MB`);
        continue;
      }
      const objectPath = `${PREFIX}/${file}`;
      paths[field] = objectPath;
      if (dryRun) continue;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(objectPath, bytes, {
        upsert: true,
        contentType: TYPES[path.extname(file).toLowerCase()],
        cacheControl: '31536000',
      });
      if (upErr) problems.push(`${file}: ${upErr.message}`);
    }
    if (paths.illustration_start === undefined) continue;
    if (!dryRun) {
      const { error: updErr } = await supabase
        .from('exercises')
        .update({ ...paths, illustration_credit: credit })
        .eq('slug', slug);
      if (updErr) {
        problems.push(`${slug}: ${updErr.message}`);
        continue;
      }
    }
    done += 1;
    console.log(`${dryRun ? '[dry run] ' : ''}${slug}: ${paths.illustration_start}${paths.illustration_end ? ` + ${paths.illustration_end}` : ''}`);
  }

  console.log(`${done} exercise(s) ${dryRun ? 'would be ' : ''}updated.`);
  if (problems.length > 0) {
    console.error(`${problems.length} problem(s):`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => fail(err.message ?? String(err)));
}
