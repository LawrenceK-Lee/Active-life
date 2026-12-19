#!/usr/bin/env node
// Builds supabase/seed/04_custom_exercises.sql from supabase/seed/custom_exercises.json
// (our own mat Pilates and warm-up exercises, our own wording, no images).
// Usage: node scripts/import-custom-exercises.mjs
import fs from 'node:fs';
import path from 'node:path';

import { DATASET_MUSCLES } from '../src/domain/training/muscles.ts';
import { ROOT } from './lib/free-exercise-db.mjs';

const SOURCE_FILE = path.join(ROOT, 'supabase', 'seed', 'custom_exercises.json');
const EXERCISES_SEED = path.join(ROOT, 'supabase', 'seed', '02_exercises.sql');
const SEED_FILE = path.join(ROOT, 'supabase', 'seed', '04_custom_exercises.sql');

const CATEGORIES = ['pilates', 'warmup'];
// Dataset vocabulary ('body only', 'bands') plus 'mat' for mat work.
const EQUIPMENT = ['mat', 'body only', 'bands'];
const LEVELS = ['beginner', 'intermediate', 'expert'];
const MEASURES = ['reps', 'time'];
const FORCES = ['push', 'pull', 'static'];
const MECHANICS = ['compound', 'isolation'];
const KEYS = [
  'slug',
  'name',
  'category',
  'primary_muscles',
  'secondary_muscles',
  'equipment',
  'level',
  'mechanic',
  'force',
  'measure',
  'instructions',
  'form_cues',
  'common_mistakes',
];
const LIMITS = {
  instructions: { min: 3, max: 8, maxWords: 35 },
  form_cues: { min: 3, max: 5, maxWords: 12 },
  common_mistakes: { min: 2, max: 4, maxWords: 12 },
};
// Plain ASCII plus the en dash (same rule as the form guides).
const ALLOWED_TEXT = /^[\x20-\x7E–]+$/;

const COLUMNS = [
  'slug',
  'name',
  'primary_muscles',
  'secondary_muscles',
  'equipment',
  'level',
  'category',
  'mechanic',
  'force',
  'instructions',
  'image_start',
  'image_end',
  'form_cues',
  'common_mistakes',
  'measure',
];
const UPDATE_COLUMNS = COLUMNS.filter((c) => c !== 'slug');

function sqlText(value) {
  if (value === null || value === undefined) return 'NULL';
  // standard_conforming_strings is on: only single quotes need escaping.
  return `'${value.replace(/'/g, "''")}'`;
}

function sqlTextArray(values) {
  return `ARRAY[${values.map(sqlText).join(', ')}]::text[]`;
}

/** Slugs present in 02_exercises.sql (each row starts with "  ('<slug>', "). */
function datasetSlugs(sql) {
  const slugs = new Set();
  for (const match of sql.matchAll(/^ {2}\('([a-z0-9][a-z0-9_-]*)', /gm)) slugs.add(match[1]);
  return slugs;
}

function checkList(errors, slug, field, list) {
  const { min, max, maxWords } = LIMITS[field];
  if (!Array.isArray(list)) {
    errors.push(`${slug}.${field}: must be an array`);
    return;
  }
  if (list.length < min || list.length > max) {
    errors.push(`${slug}.${field}: ${list.length} items, expected ${min}-${max}`);
  }
  const seen = new Set();
  for (const item of list) {
    if (typeof item !== 'string' || item.trim() !== item || item === '') {
      errors.push(`${slug}.${field}: bad item ${JSON.stringify(item)}`);
      continue;
    }
    const words = item.split(/\s+/).length;
    if (words > maxWords) errors.push(`${slug}.${field}: ${words} words (max ${maxWords})`);
    if (!ALLOWED_TEXT.test(item)) errors.push(`${slug}.${field}: non-ASCII text in "${item}"`);
    const key = item.toLowerCase();
    if (seen.has(key)) errors.push(`${slug}.${field}: duplicate "${item}"`);
    seen.add(key);
  }
}

/** Returns a list of problems; empty when the source is valid. */
export function validate(rows, dataset) {
  if (!Array.isArray(rows)) return ['custom_exercises.json must be an array'];
  const errors = [];
  const slugs = new Set();
  for (const row of rows) {
    const slug = row?.slug;
    if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(slug)) {
      errors.push(`bad slug ${JSON.stringify(slug)}`);
      continue;
    }
    if (slugs.has(slug)) errors.push(`${slug}: duplicate slug`);
    slugs.add(slug);
    if (dataset.has(slug)) errors.push(`${slug}: already a free-exercise-db slug`);
    const extra = Object.keys(row).filter((k) => !KEYS.includes(k));
    if (extra.length > 0) errors.push(`${slug}: unknown keys ${extra.join(', ')}`);
    if (typeof row.name !== 'string' || !row.name.trim() || !ALLOWED_TEXT.test(row.name)) {
      errors.push(`${slug}: bad name`);
    }
    if (!CATEGORIES.includes(row.category)) errors.push(`${slug}: category ${row.category}`);
    if (!EQUIPMENT.includes(row.equipment)) errors.push(`${slug}: equipment ${row.equipment}`);
    if (!LEVELS.includes(row.level)) errors.push(`${slug}: level ${row.level}`);
    if (!MEASURES.includes(row.measure)) errors.push(`${slug}: measure ${row.measure}`);
    if (row.force !== undefined && !FORCES.includes(row.force)) {
      errors.push(`${slug}: force ${row.force}`);
    }
    if (row.mechanic !== undefined && !MECHANICS.includes(row.mechanic)) {
      errors.push(`${slug}: mechanic ${row.mechanic}`);
    }
    for (const field of ['primary_muscles', 'secondary_muscles']) {
      const list = row[field];
      if (!Array.isArray(list)) {
        errors.push(`${slug}.${field}: must be an array`);
        continue;
      }
      for (const m of list) {
        if (!DATASET_MUSCLES.includes(m)) errors.push(`${slug}.${field}: unknown muscle ${m}`);
      }
    }
    if (!Array.isArray(row.primary_muscles) || row.primary_muscles.length === 0) {
      errors.push(`${slug}: needs at least one primary muscle`);
    }
    for (const field of ['instructions', 'form_cues', 'common_mistakes']) {
      checkList(errors, slug, field, row[field]);
    }
  }
  return errors;
}

function toRow(r) {
  return {
    slug: r.slug,
    name: r.name,
    primary_muscles: r.primary_muscles,
    secondary_muscles: r.secondary_muscles,
    equipment: r.equipment,
    level: r.level,
    category: r.category,
    mechanic: r.mechanic ?? null,
    force: r.force ?? null,
    instructions: r.instructions,
    image_start: null,
    image_end: null,
    form_cues: r.form_cues,
    common_mistakes: r.common_mistakes,
    measure: r.measure,
  };
}

function buildSql(rows) {
  const values = rows.map(
    (r) =>
      `  (${COLUMNS.map((c) => (Array.isArray(r[c]) ? sqlTextArray(r[c]) : sqlText(r[c]))).join(', ')})`,
  );
  const setList = UPDATE_COLUMNS.map((c) => `  ${c} = excluded.${c}`).join(',\n');
  const changed = `(${UPDATE_COLUMNS.map((c) => `exercises.${c}`).join(', ')}) is distinct from (${UPDATE_COLUMNS.map((c) => `excluded.${c}`).join(', ')})`;
  const counts = CATEGORIES.map((c) => `${rows.filter((r) => r.category === c).length} ${c}`);
  return [
    '-- Our own mat Pilates and warm-up exercises (own wording, no images).',
    '-- GENERATED by scripts/import-custom-exercises.mjs from supabase/seed/custom_exercises.json:',
    '-- do not edit by hand.',
    `-- ${rows.length} exercises (${counts.join(', ')}). Idempotent: upserts on slug.`,
    '',
    `insert into public.exercises (${COLUMNS.join(', ')}) values`,
    values.join(',\n'),
    'on conflict (slug) do update set',
    setList,
    `where ${changed};`,
    '',
  ].join('\n');
}

function main() {
  const source = JSON.parse(fs.readFileSync(SOURCE_FILE, 'utf8'));
  const dataset = datasetSlugs(fs.readFileSync(EXERCISES_SEED, 'utf8'));
  if (dataset.size === 0) throw new Error('No slugs found in 02_exercises.sql');
  const errors = validate(source, dataset);
  if (errors.length > 0) {
    console.error(`custom_exercises.json has ${errors.length} problem(s):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  const rows = source
    .map(toRow)
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  fs.writeFileSync(SEED_FILE, buildSql(rows));
  console.log(`Wrote ${path.relative(ROOT, SEED_FILE)}: ${rows.length} custom exercises.`);
}

main();
