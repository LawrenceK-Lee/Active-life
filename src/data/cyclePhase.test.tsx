import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { usePhaseFor } from './cyclePhase';

let mockTracking = false;
const mockFrom = jest.fn();

jest.mock('./auth', () => ({
  useSession: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));
jest.mock('./profile', () => ({
  useProfile: () => ({ data: { id: 'u1', cycle_tracking: mockTracking } }),
}));
jest.mock('./supabase', () => ({ getSupabase: () => ({ from: mockFrom }) }));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function cycleDaysQuery(rows: { date: string; flow: string }[]) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: () => Promise.resolve({ data: rows, error: null }),
  };
  return builder;
}

describe('usePhaseFor', () => {
  beforeEach(() => mockFrom.mockReset());

  it('returns null when cycle tracking is off, without reading cycle days', async () => {
    mockTracking = false;
    const { result } = await renderHook(() => usePhaseFor(), { wrapper });
    expect(result.current).toBeNull();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('returns a phase lookup from the own cycle days when tracking is on', async () => {
    mockTracking = true;
    mockFrom.mockReturnValue(
      cycleDaysQuery([
        { date: '2026-12-01', flow: 'medium' },
        { date: '2026-12-02', flow: 'heavy' },
        { date: '2026-12-03', flow: 'light' },
      ]),
    );
    const { result } = await renderHook(() => usePhaseFor(), { wrapper });
    await waitFor(() => expect(result.current).not.toBeNull());
    expect(mockFrom).toHaveBeenCalledWith('cycle_days');
    expect(result.current!('2026-12-02')).toBe('menstrual');
  });
});
