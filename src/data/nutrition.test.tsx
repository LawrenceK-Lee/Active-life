import { FunctionsHttpError } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { getFood, searchFoods, useFood, useFoodSearch, type FoodHit } from './nutrition';

const mockInvoke = jest.fn();
jest.mock('./supabase', () => ({
  getSupabase: () => ({ functions: { invoke: mockInvoke } }),
}));

const hit: FoodHit = { ref: 'cofid:18-323', name: 'Chicken, breast, grilled', provider: 'cofid' };

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  mockInvoke.mockReset();
  mockInvoke.mockResolvedValue({ data: [hit], error: null });
});

describe('searchFoods / getFood', () => {
  it('invokes nutrition-lookup with a search body', async () => {
    await expect(searchFoods('  chicken breast ', 'GB')).resolves.toEqual([hit]);
    expect(mockInvoke).toHaveBeenCalledWith('nutrition-lookup', {
      body: { action: 'search', query: 'chicken breast', country: 'GB' },
    });
    await searchFoods('oats', undefined, 5);
    expect(mockInvoke).toHaveBeenLastCalledWith('nutrition-lookup', {
      body: { action: 'search', query: 'oats', country: null, limit: 5 },
    });
  });

  it('invokes nutrition-lookup with a get body', async () => {
    mockInvoke.mockResolvedValue({ data: { ref: 'usda:171515' }, error: null });
    await expect(getFood('usda:171515')).resolves.toEqual({ ref: 'usda:171515' });
    expect(mockInvoke).toHaveBeenCalledWith('nutrition-lookup', {
      body: { action: 'get', ref: 'usda:171515' },
    });
  });

  it('surfaces the function error message', async () => {
    const response = new Response(
      JSON.stringify({ error: '`query` must be at least 2 characters.' }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      },
    );
    mockInvoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(response) });
    await expect(searchFoods('x', 'GB')).rejects.toThrow('`query` must be at least 2 characters.');
  });
});

describe('useFoodSearch', () => {
  it('does not search below 2 characters', async () => {
    const { result } = await renderHook(() => useFoodSearch('c', 'US'), { wrapper });
    await new Promise((r) => setTimeout(r, 450));
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('debounces typing into one search', async () => {
    const { result, rerender } = await renderHook(
      ({ q }: { q: string }) => useFoodSearch(q, 'AU'),
      {
        wrapper,
        initialProps: { q: '' },
      },
    );
    await rerender({ q: 'ch' });
    await rerender({ q: 'chick' });
    await rerender({ q: 'chicken' });
    await waitFor(() => expect(result.current.data).toEqual([hit]));
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledWith('nutrition-lookup', {
      body: { action: 'search', query: 'chicken', country: 'AU' },
    });
  });
});

describe('useFood', () => {
  it('waits for a ref, then fetches the detail', async () => {
    mockInvoke.mockResolvedValue({ data: { ref: 'afcd:F002594' }, error: null });
    const { result, rerender } = await renderHook(({ r }: { r: string | null }) => useFood(r), {
      wrapper,
      initialProps: { r: null },
    });
    expect(mockInvoke).not.toHaveBeenCalled();
    await rerender({ r: 'afcd:F002594' });
    await waitFor(() => expect(result.current.data).toEqual({ ref: 'afcd:F002594' }));
  });
});
