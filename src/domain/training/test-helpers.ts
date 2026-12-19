/// <reference types="node" />
// Test helper (not used by the app): parses the generated exercise seeds so tests can check
// curated slugs against them. Reads files, so only import it from *.test.ts.
import { readFileSync } from 'fs';
import { join } from 'path';

export type SeedExercise = {
  slug: string;
  name: string;
  primary: string[];
  equipment: string | null;
  level: string;
  category: string;
  measure: 'reps' | 'time';
};

const SEED_DIR = join(__dirname, '../../../supabase/seed');

// One row per line: ('slug', 'name', ARRAY[…], ARRAY[…], equipment, level, category, … 'measure')
const ROW =
  /^\s*\('((?:[^']|'')*)', '((?:[^']|'')*)', ARRAY\[(.*?)\]::text\[\], ARRAY\[.*?\]::text\[\], (NULL|null|'(?:[^']|'')*'), '([^']*)', '([^']*)'.*, '(reps|time)'\)[,;]?$/gm;

const unquote = (s: string) => s.replace(/^'|'$/g, '').replace(/''/g, "'");

function parse(file: string): Map<string, SeedExercise> {
  const sql = readFileSync(join(SEED_DIR, file), 'utf8');
  const rows = new Map<string, SeedExercise>();
  for (const m of sql.matchAll(ROW)) {
    const slug = unquote(m[1]);
    rows.set(slug, {
      slug,
      name: unquote(m[2]),
      primary: m[3] ? m[3].split(', ').map(unquote) : [],
      equipment: /^null$/i.test(m[4]) ? null : unquote(m[4]),
      level: m[5],
      category: m[6],
      measure: m[7] as 'reps' | 'time',
    });
  }
  return rows;
}

/** free-exercise-db rows (02_exercises.sql). */
export function loadDatasetSeed(): Map<string, SeedExercise> {
  return parse('02_exercises.sql');
}

/** Our own exercises (04_custom_exercises.sql). */
export function loadCustomSeed(): Map<string, SeedExercise> {
  return parse('04_custom_exercises.sql');
}

/** Every seeded exercise. */
export function loadAllSeeds(): Map<string, SeedExercise> {
  return new Map([...loadDatasetSeed(), ...loadCustomSeed()]);
}
