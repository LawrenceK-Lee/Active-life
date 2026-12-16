// Shared helpers for scripts/import-foods-*.mjs: download cache, Supabase admin client, upsert.
// The normalisers are the TypeScript files in supabase/functions/_shared/nutrition, imported
// directly (Node >= 22.18 / 23.6 strips TypeScript types without a build step).
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createClient } from '@supabase/supabase-js';

import { detailToCacheRow } from '../../supabase/functions/_shared/nutrition/cache.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RAW_DIR = path.join(ROOT, 'data', 'raw');

const USER_AGENT = 'ActiveLife/0.1 (personal app; dataset import)';
const BATCH_SIZE = 500;

export function parseArgs(argv = process.argv.slice(2)) {
  const known = new Set(['--refresh', '--dry-run']);
  for (const a of argv) {
    if (!known.has(a)) {
      console.error(
        `Unknown option ${a}. Options: --refresh (re-download), --dry-run (no database writes)`,
      );
      process.exit(2);
    }
  }
  return { refresh: argv.includes('--refresh'), dryRun: argv.includes('--dry-run') };
}

/** Downloads `url` to data/raw/<subdir>/<file> unless it is already there (or `refresh`). */
export async function download(url, subdir, file, { refresh = false } = {}) {
  const dir = path.join(RAW_DIR, subdir);
  const dest = path.join(dir, file);
  if (!refresh && fs.existsSync(dest) && fs.statSync(dest).size > 0) {
    console.log(`  cached   ${path.relative(ROOT, dest)}`);
    return dest;
  }
  fs.mkdirSync(dir, { recursive: true });
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const type = res.headers.get('content-type') ?? '';
  if (type.includes('text/html')) throw new Error(`Got an HTML page instead of data from ${url}`);
  fs.writeFileSync(`${dest}.part`, bytes);
  fs.renameSync(`${dest}.part`, dest);
  console.log(`  download ${path.relative(ROOT, dest)} (${(bytes.length / 1e6).toFixed(1)} MB)`);
  return dest;
}

export function adminClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error(
      'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (locally: API_URL and SERVICE_ROLE_KEY from `npx supabase status`).',
    );
    process.exit(2);
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function countRows(client, provider) {
  const { count, error } = await client
    .from('foods_cache')
    .select('id', { count: 'exact', head: true })
    .eq('provider', provider);
  if (error) throw new Error(`Count failed: ${error.message}`);
  return count ?? 0;
}

/**
 * Upserts normalised FoodDetails into foods_cache on (provider, provider_food_id).
 * Idempotent: re-running updates the same rows. Prints the counts.
 */
export async function upsertFoods(
  provider,
  details,
  { dryRun = false, parsed = details.length } = {},
) {
  const rows = details.map(detailToCacheRow);
  const withEnergy = rows.filter((r) => r.nutrients.kcal !== null).length;
  const withIron = rows.filter((r) => r.nutrients.iron_mg !== null).length;
  const withPortions = rows.filter((r) => r.portions.length > 0).length;
  console.log(
    `  ${provider}: ${parsed} source rows → ${rows.length} foods (${withEnergy} with kcal, ${withIron} with iron, ${withPortions} with portions)`,
  );
  if (dryRun) {
    console.log('  --dry-run: nothing written. Sample:', JSON.stringify(rows[0], null, 1));
    return { upserted: 0, before: null, after: null };
  }

  const client = adminClient();
  const before = await countRows(client, provider);
  let upserted = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    const { error } = await client
      .from('foods_cache')
      .upsert(batch, { onConflict: 'provider,provider_food_id' });
    if (error) throw new Error(`Upsert failed at row ${i}: ${error.message}`);
    upserted += batch.length;
    process.stdout.write(`\r  upserted ${upserted}/${rows.length}`);
  }
  process.stdout.write('\n');
  const after = await countRows(client, provider);
  console.log(
    `  foods_cache[${provider}]: ${before} rows before → ${after} after (${after - before} new, ${upserted} upserted)`,
  );
  return { upserted, before, after };
}
