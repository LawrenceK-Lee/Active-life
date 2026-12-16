// Request validation for the nutrition-lookup Edge Function (pure, unit-tested).

import { parseRef } from './types.ts';

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 100;

export type LookupRequest =
  | { action: 'search'; query: string; country: string | null; limit: number }
  | { action: 'get'; ref: string };

export type ParseResult = { ok: true; value: LookupRequest } | { ok: false; error: string };

const REF_PATTERN = /^[a-z]+:[A-Za-z0-9._-]{1,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates a POST body: `{ action: 'search', query, country, limit? }` or `{ action: 'get', ref }`. */
export function parseLookupRequest(body: unknown): ParseResult {
  if (!isRecord(body)) return { ok: false, error: 'Body must be a JSON object.' };

  if (body.action === 'search') {
    if (typeof body.query !== 'string') return { ok: false, error: '`query` must be a string.' };
    const query = body.query.replace(/\s+/g, ' ').trim();
    if (query.length < MIN_QUERY_LENGTH) {
      return { ok: false, error: `\`query\` must be at least ${MIN_QUERY_LENGTH} characters.` };
    }
    if (query.length > MAX_QUERY_LENGTH) {
      return { ok: false, error: `\`query\` must be at most ${MAX_QUERY_LENGTH} characters.` };
    }

    let country: string | null = null;
    if (body.country !== undefined && body.country !== null && body.country !== '') {
      if (typeof body.country !== 'string' || !/^[A-Za-z]{2}$/.test(body.country.trim())) {
        return { ok: false, error: '`country` must be a two-letter ISO country code or null.' };
      }
      country = body.country.trim().toUpperCase();
    }

    let limit = DEFAULT_LIMIT;
    if (body.limit !== undefined && body.limit !== null) {
      if (
        typeof body.limit !== 'number' ||
        !Number.isInteger(body.limit) ||
        body.limit < 1 ||
        body.limit > MAX_LIMIT
      ) {
        return { ok: false, error: `\`limit\` must be an integer from 1 to ${MAX_LIMIT}.` };
      }
      limit = body.limit;
    }

    return { ok: true, value: { action: 'search', query, country, limit } };
  }

  if (body.action === 'get') {
    if (typeof body.ref !== 'string') return { ok: false, error: '`ref` must be a string.' };
    const ref = body.ref.trim();
    if (!REF_PATTERN.test(ref) || parseRef(ref) === null) {
      return {
        ok: false,
        error:
          '`ref` must look like "<provider>:<id>" with provider usda, cnf, cofid, afcd or off.',
      };
    }
    return { ok: true, value: { action: 'get', ref } };
  }

  return { ok: false, error: '`action` must be "search" or "get".' };
}
