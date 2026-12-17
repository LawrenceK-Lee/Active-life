// meal-lookup: nutrition for a meal that was eaten but not planned (restaurant, takeaway, fast food).
//
//   POST { query, country?, web? } → MealLookupResult
//
// 1. Food databases with per-serving sizes: USDA branded + FNDDS fast-food entries, Open Food Facts.
// 2. With web: true (the app asks when 1 found nothing or the user wants more), Claude searches the
//    web for the restaurant's published nutrition, or gives a marked estimate.
// The app always lets the user type calories by hand if nothing fits.
// Secrets: USDA_API_KEY, ANTHROPIC_API_KEY (web step). Optional PRO_REQUIRED_FOR_AI=true gates step 2.

import { AiUnavailableError, lookupMealOnline } from '../_shared/deno/claude.ts';
import { CORS_HEADERS, json, readJson, requirePro, requireUser } from '../_shared/deno/http.ts';
import { mealCandidatesFromHits, parseMealRequest } from '../_shared/meals/candidates.ts';
import type { MealCandidate, MealLookupResult } from '../_shared/meals/types.ts';
import { normaliseOffSearch, OFF_USER_AGENT, offSearchUrl } from '../_shared/nutrition/off.ts';
import type { FoodHit } from '../_shared/nutrition/types.ts';
import { normaliseUsdaSearch, usdaMealSearchUrl } from '../_shared/nutrition/usda.ts';

const TIMEOUT_MS = 8_000;
const USDA_API_KEY = Deno.env.get('USDA_API_KEY') || 'DEMO_KEY';

async function fetchHits(
  url: string,
  normalise: (j: unknown, n: number) => FoodHit[],
  headers = {},
) {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel();
      console.warn(`meal-lookup: ${new URL(url).host} answered ${res.status}`);
      return [];
    }
    return normalise(await res.json(), 15);
  } catch (e) {
    console.warn(`meal-lookup: ${new URL(url).host} failed: ${e instanceof Error ? e.message : e}`);
    return [];
  }
}

async function databaseCandidates(query: string): Promise<MealCandidate[]> {
  const [usda, off] = await Promise.all([
    fetchHits(usdaMealSearchUrl(query, 15, USDA_API_KEY), normaliseUsdaSearch),
    fetchHits(offSearchUrl(query, 15), normaliseOffSearch, { 'User-Agent': OFF_USER_AGENT }),
  ]);
  return [...mealCandidatesFromHits(usda, 4), ...mealCandidatesFromHits(off, 2)];
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const user = await requireUser(req);
  if ('response' in user) return user.response;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const parsed = parseMealRequest(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const { query, country, web } = parsed.value;

  if (!web) {
    const result: MealLookupResult = {
      candidates: await databaseCandidates(query),
      searchedWeb: false,
    };
    return json(result);
  }

  const gate = await requirePro(user.jwt);
  if (gate) return gate;
  try {
    const result: MealLookupResult = {
      candidates: await lookupMealOnline(query, country),
      searchedWeb: true,
    };
    return json(result);
  } catch (e) {
    const webError =
      e instanceof AiUnavailableError
        ? e.message
        : 'The web search didn’t work this time. Try again or type the calories.';
    if (!(e instanceof AiUnavailableError)) console.error('meal-lookup web:', e);
    const result: MealLookupResult = { candidates: [], searchedWeb: true, webError };
    return json(result);
  }
});
