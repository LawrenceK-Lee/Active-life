// nutrition-lookup: ingredient search and details by country (docs/SPEC.md §7).
//
//   POST { action: 'search', query, country, limit? } → FoodHit[]
//   POST { action: 'get', ref }                        → FoodDetail
//
// Bulk sources (CoFID, AFCD, CNF) are searched in foods_cache (filled by scripts/import-foods-*.mjs).
// USDA and Open Food Facts are fetched live; `get` results are upserted into foods_cache.
// Response headers `x-nutrition-provider` / `x-nutrition-tried` say which provider answered.
// Sources, licences and attribution: ./SOURCES.md. Pure logic lives in ../_shared/nutrition.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

import {
  detailToCacheRow,
  storedRowToDetail,
  storedRowToHit,
  type StoredFoodRow,
} from '../_shared/nutrition/cache.ts';
import {
  normaliseOffProduct,
  normaliseOffSearch,
  OFF_USER_AGENT,
  OffNotFoundError,
  offProductUrl,
  offSearchUrl,
} from '../_shared/nutrition/off.ts';
import { isBulkProvider, providersForCountry } from '../_shared/nutrition/providers.ts';
import {
  parseRef,
  type FoodDetail,
  type FoodHit,
  type ProviderId,
} from '../_shared/nutrition/types.ts';
import {
  normaliseUsdaFood,
  normaliseUsdaSearch,
  usdaFoodUrl,
  usdaSearchUrl,
} from '../_shared/nutrition/usda.ts';
import { parseLookupRequest } from '../_shared/nutrition/validate.ts';

const PROVIDER_TIMEOUT_MS = 8_000;
/** Live (API) results cached in foods_cache are reused for this long by `get`. */
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const USDA_API_KEY = Deno.env.get('USDA_API_KEY') || 'DEMO_KEY';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'x-nutrition-provider, x-nutrition-tried',
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', ...extra },
  });
}

function admin(): SupabaseClient {
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A client acting as the caller, so foods_cache reads go through RLS and grants. */
function asUser(jwt: string): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  });
  if (res.status === 404) {
    await res.body?.cancel();
    throw new HttpError(404, 'Not found');
  }
  if (res.status === 429) {
    await res.body?.cancel();
    throw new HttpError(503, `Rate limit reached at ${new URL(url).host}, try again later.`);
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
    throw new Error(`HTTP ${res.status} ${detail}`);
  }
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('json')) {
    await res.body?.cancel();
    throw new Error(`Unexpected ${type || 'non-JSON'} response`);
  }
  return await res.json();
}

// ---------------------------------------------------------------------------
// search
// ---------------------------------------------------------------------------

async function searchCache(
  db: SupabaseClient,
  providers: ProviderId[],
  query: string,
  limit: number,
): Promise<FoodHit[]> {
  const { data, error } = await db
    .rpc('search_foods', { q: query, providers, lim: limit })
    .abortSignal(AbortSignal.timeout(PROVIDER_TIMEOUT_MS));
  if (error) throw new Error(`search_foods: ${error.message}`);
  return ((data ?? []) as StoredFoodRow[]).map(storedRowToHit);
}

async function searchProvider(
  db: SupabaseClient,
  provider: ProviderId,
  query: string,
  limit: number,
): Promise<FoodHit[]> {
  if (isBulkProvider(provider)) return await searchCache(db, [provider], query, limit);
  if (provider === 'usda')
    return normaliseUsdaSearch(await fetchJson(usdaSearchUrl(query, limit, USDA_API_KEY)), limit);
  return normaliseOffSearch(
    await fetchJson(offSearchUrl(query, limit), { 'User-Agent': OFF_USER_AGENT }),
    limit,
  );
}

async function search(
  db: SupabaseClient,
  query: string,
  country: string | null,
  limit: number,
): Promise<Response> {
  const tried: string[] = [];
  for (const provider of providersForCountry(country)) {
    try {
      const hits = await searchProvider(db, provider, query, limit);
      tried.push(`${provider}:${hits.length}`);
      if (hits.length > 0) {
        return json(hits, 200, {
          'x-nutrition-provider': provider,
          'x-nutrition-tried': tried.join(','),
        });
      }
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      tried.push(`${provider}:error`);
      console.warn(`nutrition-lookup: ${provider} search failed: ${reason}`);
    }
  }
  return json([], 200, { 'x-nutrition-provider': 'none', 'x-nutrition-tried': tried.join(',') });
}

// ---------------------------------------------------------------------------
// get
// ---------------------------------------------------------------------------

async function readCached(
  db: SupabaseClient,
  provider: ProviderId,
  id: string,
): Promise<{ detail: FoodDetail; updatedAt: number } | null> {
  const { data, error } = await db
    .from('foods_cache')
    .select('provider, provider_food_id, name, nutrients, portions, updated_at')
    .eq('provider', provider)
    .eq('provider_food_id', id)
    .abortSignal(AbortSignal.timeout(PROVIDER_TIMEOUT_MS))
    .maybeSingle();
  if (error) throw new Error(`foods_cache: ${error.message}`);
  if (!data) return null;
  return {
    detail: storedRowToDetail(data as StoredFoodRow),
    updatedAt: Date.parse(String(data.updated_at)),
  };
}

async function fetchLive(provider: ProviderId, id: string): Promise<FoodDetail> {
  if (provider === 'usda') {
    if (!/^\d+$/.test(id)) throw new HttpError(400, 'USDA ids are numeric.');
    return normaliseUsdaFood(await fetchJson(usdaFoodUrl(id, USDA_API_KEY)));
  }
  try {
    return normaliseOffProduct(
      await fetchJson(offProductUrl(id), { 'User-Agent': OFF_USER_AGENT }),
    );
  } catch (e) {
    if (e instanceof OffNotFoundError) throw new HttpError(404, e.message);
    throw e;
  }
}

async function get(db: SupabaseClient, ref: string): Promise<Response> {
  const parsed = parseRef(ref);
  if (!parsed) return json({ error: 'Unknown food ref.' }, 400);
  const { provider, id } = parsed;

  const cached = await readCached(db, provider, id);
  if (isBulkProvider(provider)) {
    if (!cached)
      return json({ error: `No ${provider} food ${id}. Run the ${provider} import script.` }, 404);
    return json(cached.detail, 200, {
      'x-nutrition-provider': provider,
      'x-nutrition-tried': `${provider}:cache`,
    });
  }

  if (cached && Date.now() - cached.updatedAt < CACHE_TTL_MS) {
    return json(cached.detail, 200, {
      'x-nutrition-provider': provider,
      'x-nutrition-tried': `${provider}:cache`,
    });
  }

  let detail: FoodDetail;
  try {
    detail = await fetchLive(provider, id);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404)
      return json({ error: `No ${provider} food ${id}.` }, 404);
    if (e instanceof HttpError && e.status === 400) return json({ error: e.message }, 400);
    console.warn(`nutrition-lookup: ${provider} get failed: ${e instanceof Error ? e.message : e}`);
    if (cached) {
      return json(cached.detail, 200, {
        'x-nutrition-provider': provider,
        'x-nutrition-tried': `${provider}:stale-cache`,
      });
    }
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    return json({ error: `${provider} is unavailable, try again later.` }, 502);
  }

  const { error } = await admin()
    .from('foods_cache')
    .upsert(detailToCacheRow(detail), { onConflict: 'provider,provider_food_id' });
  if (error) console.warn(`nutrition-lookup: cache upsert failed: ${error.message}`);

  return json(detail, 200, {
    'x-nutrition-provider': provider,
    'x-nutrition-tried': `${provider}:live`,
  });
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  // The platform verifies the JWT signature (verify_jwt); also require a signed-in user, not the anon key.
  const jwt = req.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!jwt) return json({ error: 'Sign in first.' }, 401);
  const { data: auth, error: authError } = await admin().auth.getUser(jwt);
  if (authError || !auth.user) return json({ error: 'Sign in first.' }, 401);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Body must be JSON.' }, 400);
  }
  const parsed = parseLookupRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const db = asUser(jwt);
  try {
    const request = parsed.value;
    return request.action === 'search'
      ? await search(db, request.query, request.country, request.limit)
      : await get(db, request.ref);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error('nutrition-lookup:', e);
    return json({ error: 'Lookup failed.' }, 500);
  }
});
