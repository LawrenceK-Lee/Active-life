/// <reference types="node" />
import { readFileSync } from 'fs';
import { join } from 'path';

import {
  CATALOG_ENTRIES,
  CORE_CATALOG,
  CORE_SLUGS,
  MOVEMENT_PATTERNS,
  NOT_FOR_NOVICES,
  catalogEntry,
  filterForLevel,
  levelAllowed,
  tierAvailable,
  tierDistance,
} from './catalog';

type SeedRow = {
  name: string;
  primary: string[];
  equipment: string | null;
  level: string;
  category: string;
};

// Parses the generated seed: one `('slug', 'name', ARRAY[…], ARRAY[…], equipment, level, category, …` per row.
function loadSeed(): Map<string, SeedRow> {
  const sql = readFileSync(join(__dirname, '../../../supabase/seed/02_exercises.sql'), 'utf8');
  const row =
    /^\s*\('((?:[^']|'')*)', '((?:[^']|'')*)', ARRAY\[(.*?)\]::text\[\], ARRAY\[.*?\]::text\[\], (null|'(?:[^']|'')*'), '([^']*)', '([^']*)'/gm;
  const unquote = (s: string) => s.replace(/^'|'$/g, '').replace(/''/g, "'");
  const rows = new Map<string, SeedRow>();
  for (const m of sql.matchAll(row)) {
    rows.set(unquote(m[1]), {
      name: unquote(m[2]),
      primary: m[3] ? m[3].split(', ').map(unquote) : [],
      equipment: m[4] === 'null' ? null : unquote(m[4]),
      level: m[5],
      category: m[6],
    });
  }
  return rows;
}

const seed = loadSeed();

describe('CORE_CATALOG', () => {
  it('parses the full seed', () => {
    expect(seed.size).toBe(887);
  });

  it('uses only slugs that exist in the seed, with matching data', () => {
    for (const entry of CATALOG_ENTRIES) {
      const row = seed.get(entry.slug);
      expect(row).toBeDefined();
      expect({
        slug: entry.slug,
        name: entry.name,
        equipment: entry.equipment,
        level: entry.level,
        category: entry.category,
        primary: [...entry.primaryMuscles],
      }).toEqual({
        slug: entry.slug,
        name: row!.name,
        equipment: row!.equipment,
        level: row!.level,
        category: row!.category,
        primary: row!.primary,
      });
    }
  });

  it('tags tiers from the dataset equipment', () => {
    for (const entry of CATALOG_ENTRIES) {
      const expected =
        entry.equipment === 'body only' || entry.equipment === 'bands'
          ? 'bodyweight'
          : entry.equipment === 'dumbbell' || entry.equipment === 'kettlebells'
            ? 'dumbbells'
            : 'full_gym';
      expect([entry.slug, entry.tier]).toEqual([entry.slug, expected]);
    }
  });

  it('has 60–80 unique slugs and every pattern filled', () => {
    expect(CORE_SLUGS.length).toBeGreaterThanOrEqual(60);
    expect(CORE_SLUGS.length).toBeLessThanOrEqual(80);
    expect(new Set(CORE_SLUGS).size).toBe(CORE_SLUGS.length);
    for (const pattern of MOVEMENT_PATTERNS) {
      expect(CORE_CATALOG[pattern].length).toBeGreaterThan(0);
      for (const entry of CORE_CATALOG[pattern]) expect(entry.pattern).toBe(pattern);
    }
    expect(CORE_SLUGS).toEqual(CATALOG_ENTRIES.map((e) => e.slug));
  });

  it('includes the staples', () => {
    for (const slug of [
      'barbell_squat',
      'goblet_squat',
      'romanian_deadlift',
      'barbell_deadlift',
      'barbell_hip_thrust',
      'split_squat_with_dumbbells',
      'barbell_bench_press_-_medium_grip',
      'dumbbell_bench_press',
      'pushups',
      'standing_military_press',
      'bent_over_barbell_row',
      'one-arm_dumbbell_row',
      'wide-grip_lat_pulldown',
      'pullups',
      'face_pull',
      'dumbbell_bicep_curl',
      'triceps_pushdown',
      'side_lateral_raise',
      'plank',
      'dead_bug',
      'standing_calf_raises',
    ]) {
      expect(catalogEntry(slug)).toBeDefined();
    }
  });

  it('uses stretching for mobility and cardio for conditioning', () => {
    for (const entry of CORE_CATALOG.mobility) expect(entry.category).toBe('stretching');
    for (const entry of CORE_CATALOG.conditioning) expect(entry.category).toBe('cardio');
  });

  it('has a beginner option for every pattern at every equipment tier but bodyweight biceps', () => {
    for (const pattern of MOVEMENT_PATTERNS) {
      for (const tier of ['bodyweight', 'dumbbells', 'full_gym'] as const) {
        const options = CORE_CATALOG[pattern].filter(
          (e) => tierAvailable(e.tier, tier) && levelAllowed(e.level, 'beginner'),
        );
        if (pattern === 'biceps' && tier === 'bodyweight') expect(options).toEqual([]);
        else expect([pattern, tier, options.length > 0]).toEqual([pattern, tier, true]);
      }
    }
  });

  it('flags dataset-beginner lifts that are hard for novices', () => {
    expect([...NOT_FOR_NOVICES].sort()).toEqual(
      ['bench_dips', 'chin-up', 'pullups', 'trap_bar_deadlift'].sort(),
    );
    for (const entry of CATALOG_ENTRIES) {
      expect([entry.slug, entry.beginnerFriendly]).toEqual([
        entry.slug,
        !NOT_FOR_NOVICES.has(entry.slug),
      ]);
    }
    for (const slug of NOT_FOR_NOVICES) expect(catalogEntry(slug)?.level).toBe('beginner');
  });

  it('filters by level with fallbacks', () => {
    const slugs = (level: 'beginner' | 'intermediate', pattern: keyof typeof CORE_CATALOG) =>
      filterForLevel(CORE_CATALOG[pattern], level).map((e) => e.slug);
    expect(slugs('beginner', 'vertical_pull')).toEqual([
      'wide-grip_lat_pulldown',
      'close-grip_front_lat_pulldown',
    ]);
    expect(slugs('intermediate', 'vertical_pull')).toHaveLength(4);
    // Only flagged lifts left: beginners still get them.
    expect(
      filterForLevel(
        CORE_CATALOG.vertical_pull.filter((e) => e.tier === 'bodyweight'),
        'beginner',
      ).map((e) => e.slug),
    ).toEqual(['pullups', 'chin-up']);
    // Only intermediate-level lifts left: beginners still get them.
    expect(
      filterForLevel(
        CORE_CATALOG.hinge.filter((e) => e.level === 'intermediate'),
        'beginner',
      ).map((e) => e.slug),
    ).toEqual(['romanian_deadlift', 'barbell_deadlift', 'one-arm_kettlebell_swings']);
  });

  it('measures tier distance from the user equipment', () => {
    expect(tierDistance('full_gym', 'full_gym')).toBe(0);
    expect(tierDistance('dumbbells', 'full_gym')).toBe(1);
    expect(tierDistance('bodyweight', 'full_gym')).toBe(2);
    expect(tierDistance('bodyweight', 'dumbbells')).toBe(1);
  });

  it('nests equipment tiers and levels', () => {
    expect(tierAvailable('bodyweight', 'bodyweight')).toBe(true);
    expect(tierAvailable('dumbbells', 'bodyweight')).toBe(false);
    expect(tierAvailable('dumbbells', 'full_gym')).toBe(true);
    expect(tierAvailable('full_gym', 'dumbbells')).toBe(false);
    expect(levelAllowed('intermediate', 'beginner')).toBe(false);
    expect(levelAllowed('beginner', 'intermediate')).toBe(true);
  });
});
