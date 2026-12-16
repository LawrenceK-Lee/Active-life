import { DEFAULT_LIMIT, parseLookupRequest } from '../validate.ts';

describe('parseLookupRequest', () => {
  it('accepts a search and normalises it', () => {
    expect(
      parseLookupRequest({ action: 'search', query: '  chicken   breast ', country: 'gb' }),
    ).toEqual({
      ok: true,
      value: { action: 'search', query: 'chicken breast', country: 'GB', limit: DEFAULT_LIMIT },
    });
    expect(
      parseLookupRequest({ action: 'search', query: 'oats', country: null, limit: 5 }),
    ).toEqual({
      ok: true,
      value: { action: 'search', query: 'oats', country: null, limit: 5 },
    });
  });

  it('accepts a get', () => {
    expect(parseLookupRequest({ action: 'get', ref: 'cofid:18-323' })).toEqual({
      ok: true,
      value: { action: 'get', ref: 'cofid:18-323' },
    });
  });

  it.each([
    [null, /JSON object/],
    [[], /JSON object/],
    ['search', /JSON object/],
    [{ action: 'delete' }, /action/],
    [{ action: 'search', query: 3 }, /query/],
    [{ action: 'search', query: 'a' }, /at least 2/],
    [{ action: 'search', query: 'x'.repeat(101) }, /at most 100/],
    [{ action: 'search', query: 'oats', country: 'GBR' }, /country/],
    [{ action: 'search', query: 'oats', country: 12 }, /country/],
    [{ action: 'search', query: 'oats', limit: 0 }, /limit/],
    [{ action: 'search', query: 'oats', limit: 51 }, /limit/],
    [{ action: 'search', query: 'oats', limit: 2.5 }, /limit/],
    [{ action: 'get' }, /ref/],
    [{ action: 'get', ref: 'nope:1' }, /ref/],
    [{ action: 'get', ref: 'usda:' }, /ref/],
    [{ action: 'get', ref: 'usda:1 OR 1=1' }, /ref/],
  ])('rejects %j', (body, message) => {
    const result = parseLookupRequest(body);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(message);
  });
});
