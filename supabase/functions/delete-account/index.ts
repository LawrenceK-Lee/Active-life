// delete-account: permanently deletes the signed-in user (Settings → Delete account).
//
//   POST (no body needed) → { ok: true }
//
// The user is taken from the Authorization JWT only; anything in the body is ignored, so a caller
// can never delete someone else. With the service role it then:
//   1. removes every Storage object under the user's own folder in USER_BUCKETS
//      (recipe photos live at recipe-images/<uid>/<uuid>.<ext>, see the recipe_images migration);
//      shared buckets such as exercise-images are never touched;
//   2. deletes the auth user. Every user table references auth.users ON DELETE CASCADE
//      (profiles, partner_links, cycle_days, routines, workout_sessions, recipes, tags, meal_plans,
//      entitlements, access_code_redemptions, and their child rows), so the database rows go with it.
//      supabase/tests/070_account_deletion.sql guards this.
// Storage goes first: if it fails the account is intact and the user can simply try again.
// Errors: 401 without a valid user JWT, 405 for other methods, 500 (details logged here only).

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { admin, CORS_HEADERS, json } from '../_shared/deno/http.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

/** Buckets that hold user files under a `<uid>/` folder. */
const USER_BUCKETS = ['recipe-images'] as const;

const PAGE_SIZE = 1000;
/** Safety stop for the list → remove loop (each round removes up to PAGE_SIZE files). */
const MAX_ROUNDS = 500;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The user the JWT belongs to (checked with the auth server), or null. */
async function callerId(req: Request): Promise<string | null> {
  const jwt = req.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!jwt) return null;
  const anon = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await anon.auth.getUser(jwt);
  const id = data.user?.id;
  if (error || !id || !UUID.test(id)) return null;
  return id;
}

/** Removes every object under `folder` (recursively) in `bucket`; returns how many. */
async function removeFolder(db: SupabaseClient, bucket: string, folder: string): Promise<number> {
  const storage = db.storage.from(bucket);
  let removed = 0;
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    // Always the first page: removed files drop out of the listing.
    const { data, error } = await storage.list(folder, { limit: PAGE_SIZE, offset: 0 });
    if (error) throw new Error(`list ${bucket}/${folder}: ${error.message}`);
    if (!data || data.length === 0) return removed;

    // Entries without an id are sub-folders (virtual): empty them first.
    for (const entry of data.filter((e) => e.id === null)) {
      removed += await removeFolder(db, bucket, `${folder}/${entry.name}`);
    }
    const files = data.filter((e) => e.id !== null).map((e) => `${folder}/${e.name}`);
    if (files.length > 0) {
      const { data: gone, error: removeError } = await storage.remove(files);
      if (removeError) throw new Error(`remove ${bucket}/${folder}: ${removeError.message}`);
      if (!gone || gone.length === 0) throw new Error(`remove ${bucket}/${folder}: no progress`);
      removed += gone.length;
    }
  }
  throw new Error(`remove ${bucket}/${folder}: too many objects`);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  let uid: string | null;
  try {
    uid = await callerId(req);
  } catch (e) {
    console.error('delete-account: auth check failed:', e);
    return json({ error: 'Couldn’t delete your account. Please try again.' }, 500);
  }
  if (!uid) return json({ error: 'Sign in first.' }, 401);

  const db = admin();
  try {
    let files = 0;
    for (const bucket of USER_BUCKETS) files += await removeFolder(db, bucket, uid);

    const { error } = await db.auth.admin.deleteUser(uid);
    if (error) throw new Error(`deleteUser: ${error.message}`);

    console.log(`delete-account: deleted user ${uid} (${files} storage objects)`);
    return json({ ok: true });
  } catch (e) {
    console.error(`delete-account: failed for ${uid}:`, e);
    return json({ error: 'Couldn’t delete your account. Please try again.' }, 500);
  }
});
