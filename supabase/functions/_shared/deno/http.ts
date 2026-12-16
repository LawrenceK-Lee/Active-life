// Shared Edge Function plumbing: CORS, JSON responses, the signed-in user, and the Pro check.
// Deno only (npm: specifiers), so tsconfig excludes supabase/functions/_shared/deno/.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', ...extra },
  });
}

export function admin(): SupabaseClient {
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A client acting as the caller, so reads and RPCs go through RLS. */
export function asUser(jwt: string): SupabaseClient {
  return createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The caller's JWT when it belongs to a signed-in user, else a 401 response. */
export async function requireUser(req: Request): Promise<{ jwt: string } | { response: Response }> {
  const jwt = req.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!jwt) return { response: json({ error: 'Sign in first.' }, 401) };
  const { data, error } = await admin().auth.getUser(jwt);
  if (error || !data.user) return { response: json({ error: 'Sign in first.' }, 401) };
  return { jwt };
}

/**
 * When the PRO_REQUIRED_FOR_AI secret is "true", AI features need Pro (paid or complimentary,
 * see public.has_pro()). Off by default, so nothing is locked until the paywall goes live.
 */
export async function requirePro(jwt: string): Promise<Response | null> {
  if (Deno.env.get('PRO_REQUIRED_FOR_AI') !== 'true') return null;
  const { data, error } = await asUser(jwt).rpc('has_pro');
  if (error) {
    console.error('has_pro failed:', error.message);
    return json({ error: 'Couldn’t check your plan, try again.' }, 503);
  }
  return data === true
    ? null
    : json({ error: 'This is an Active Life Pro feature.', code: 'pro_required' }, 402);
}

export async function readJson(req: Request): Promise<unknown | Response> {
  try {
    return await req.json();
  } catch {
    return json({ error: 'Body must be JSON.' }, 400);
  }
}
