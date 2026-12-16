#!/usr/bin/env node
// Uploads free-exercise-db images (public domain, Unlicense) to the exercise-images bucket.
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/upload-exercise-images.mjs [--limit N] [--refresh]
//   --limit N   only process the first N exercises (by slug), i.e. up to 2N images
//   --refresh   re-download exercises.json
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';

import { createClient } from '@supabase/supabase-js';

import {
  BUCKET,
  IMAGES_DIR,
  datasetImageUrl,
  loadDataset,
  slugFromId,
} from './lib/free-exercise-db.mjs';

const CONCURRENCY = 8;
const ATTEMPTS = 4;

function usage(message) {
  console.error(`${message}

Set these environment variables, then re-run:
  SUPABASE_URL               API URL       (local: "API_URL" from \`npx supabase status\`;
                                            production: Dashboard > Project Settings > API)
  SUPABASE_SERVICE_ROLE_KEY  service role key (local: "SERVICE_ROLE_KEY" from \`npx supabase status\`;
                                            production: Dashboard > Project Settings > API keys)

Example (Git Bash, local):
  SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=<key> node scripts/upload-exercise-images.mjs --limit 20`);
  process.exit(1);
}

function parseLimit(argv) {
  const i = argv.indexOf('--limit');
  if (i === -1) return Infinity;
  const n = Number(argv[i + 1]);
  if (!Number.isInteger(n) || n <= 0) usage('--limit needs a positive integer.');
  return n;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withRetry(label, fn) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= ATTEMPTS) throw new Error(`${label}: ${err.message ?? err}`);
      await sleep(500 * 2 ** (attempt - 1));
    }
  }
}

/** Returns the image bytes, from the local cache or downloaded from GitHub. */
async function getImage(datasetPath) {
  const file = path.join(IMAGES_DIR, ...datasetPath.split('/'));
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const bytes = await withRetry(`download ${datasetPath}`, async () => {
    const res = await fetch(datasetImageUrl(datasetPath));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  return bytes;
}

async function main() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) usage('Missing SUPABASE_URL and/or SUPABASE_SERVICE_ROLE_KEY.');
  const limit = parseLimit(process.argv);

  const data = await loadDataset({ refresh: process.argv.includes('--refresh') });
  const exercises = data
    .map((e) => ({ slug: slugFromId(e.id), images: e.images ?? [] }))
    .filter((e) => e.images.length > 0)
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, limit);
  const total = exercises.reduce((n, e) => n + e.images.length, 0);

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const storage = supabase.storage.from(BUCKET);

  const stats = { uploaded: 0, skipped: 0, failed: 0 };
  const failures = [];
  const isTty = process.stdout.isTTY;
  const progress = (final = false) => {
    const done = stats.uploaded + stats.skipped + stats.failed;
    const line = `[${done}/${total}] uploaded ${stats.uploaded}, skipped ${stats.skipped}, failed ${stats.failed}`;
    if (isTty) process.stdout.write(`\r${line}${final ? '\n' : ''}`);
    else if (final || done % 50 === 0) console.log(line);
  };

  async function processExercise(ex) {
    let existing;
    try {
      existing = await withRetry(`list ${ex.slug}`, async () => {
        const { data: objs, error } = await storage.list(ex.slug, { limit: 100 });
        if (error) throw error;
        return new Set(objs.map((o) => o.name));
      });
    } catch (err) {
      stats.failed += ex.images.length;
      failures.push(err.message);
      progress();
      return;
    }
    for (let n = 0; n < ex.images.length; n++) {
      const name = `${n}.jpg`;
      const objectPath = `${ex.slug}/${name}`;
      if (existing.has(name)) {
        stats.skipped++;
        progress();
        continue;
      }
      try {
        const bytes = await getImage(ex.images[n]);
        await withRetry(`upload ${objectPath}`, async () => {
          const { error } = await storage.upload(objectPath, bytes, {
            upsert: true,
            contentType: 'image/jpeg',
            cacheControl: '31536000',
          });
          if (error) throw error;
        });
        stats.uploaded++;
      } catch (err) {
        stats.failed++;
        failures.push(err.message);
      }
      progress();
    }
  }

  console.log(`Uploading ${total} images for ${exercises.length} exercises to bucket "${BUCKET}" at ${url}`);
  const started = Date.now();
  let next = 0;
  const workers = Array.from({ length: Math.min(CONCURRENCY, exercises.length) }, async () => {
    while (next < exercises.length) await processExercise(exercises[next++]);
  });
  await Promise.all(workers);
  progress(true);
  console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s.`);

  if (failures.length > 0) {
    console.error(`${failures.length} failure(s):`);
    for (const f of failures.slice(0, 20)) console.error(`  ${f}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
