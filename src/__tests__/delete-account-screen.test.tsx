import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import DeleteAccountScreen from '../../app/delete-account';
import { DELETE_ACCOUNT_ERROR } from '@/data/account';
import { DEFAULT_THEME, ThemeProvider, useThemeStore } from '@/theme';

const mockInvoke = jest.fn();
const mockSignOut = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: mockBack, replace: jest.fn() }),
}));

jest.mock('@/data/supabase', () => ({
  getSupabase: () => ({
    functions: { invoke: (...args: unknown[]) => mockInvoke(...args) },
    auth: {
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: (...args: unknown[]) => mockSignOut(...args),
    },
  }),
}));

jest.mock('@/data', () => ({
  ...jest.requireActual('@/data'),
  useProfile: () => ({ data: { id: 'u1', username: 'sage.lifter' } }),
}));

async function renderScreen() {
  // gcTime Infinity: no garbage-collection timers left running after the test.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  await render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <DeleteAccountScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

const deleteButton = () => screen.getByRole('button', { name: 'Delete my account' });

describe('DeleteAccountScreen', () => {
  beforeEach(() => {
    mockInvoke.mockReset();
    mockSignOut.mockReset().mockResolvedValue({ error: null });
    mockBack.mockReset();
    useThemeStore.setState({ themeId: 'clay', mode: 'dark' });
  });

  afterAll(() => useThemeStore.setState(DEFAULT_THEME));

  it('explains what is deleted and enables the button only when the username matches', async () => {
    await renderScreen();
    expect(screen.getByText('Delete your account')).toBeTruthy();
    expect(screen.getByText(/recipes and\s+photos, meal plans, and partner link/)).toBeTruthy();
    expect(screen.getByText("This can't be undone.")).toBeTruthy();

    expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: true });
    const input = screen.getByLabelText('Type your username to confirm');
    await fireEvent.changeText(input, 'sage');
    expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(input, 'Sage.Lifter');
    expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: false });

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockBack).toHaveBeenCalled();
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('does nothing when pressed before the username matches', async () => {
    await renderScreen();
    await fireEvent.press(deleteButton());
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('on success calls the function, clears local data, then signs out', async () => {
    let resolveInvoke: (v: unknown) => void = () => {};
    mockInvoke.mockReturnValue(new Promise((r) => (resolveInvoke = r)));
    const queryClient = await renderScreen();
    queryClient.setQueryData(['profile', 'u1'], { id: 'u1' });

    await fireEvent.changeText(
      screen.getByLabelText('Type your username to confirm'),
      'sage.lifter',
    );
    await fireEvent.press(deleteButton());

    // Running: disabled with a spinner.
    await waitFor(() =>
      expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: true, busy: true }),
    );
    expect(mockInvoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
    expect(mockSignOut).not.toHaveBeenCalled();

    resolveInvoke({ data: { ok: true }, error: null });
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' }));
    expect(mockInvoke.mock.invocationCallOrder[0]).toBeLessThan(
      mockSignOut.mock.invocationCallOrder[0],
    );
    expect(useThemeStore.getState()).toMatchObject(DEFAULT_THEME);
    await waitFor(() => expect(queryClient.getQueryData(['profile', 'u1'])).toBeUndefined());
  });

  it('on failure shows a message and does not sign out', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('Edge Function returned 500') });
    await renderScreen();

    await fireEvent.changeText(
      screen.getByLabelText('Type your username to confirm'),
      'sage.lifter',
    );
    await fireEvent.press(deleteButton());

    expect(await screen.findByText(DELETE_ACCOUNT_ERROR)).toBeTruthy();
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(useThemeStore.getState()).toMatchObject({ themeId: 'clay', mode: 'dark' });
    // Can try again.
    expect(deleteButton().props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('treats a network failure like any other error', async () => {
    mockInvoke.mockRejectedValue(new Error('Network request failed'));
    await renderScreen();
    await fireEvent.changeText(
      screen.getByLabelText('Type your username to confirm'),
      'sage.lifter',
    );
    await fireEvent.press(deleteButton());
    expect(await screen.findByText(DELETE_ACCOUNT_ERROR)).toBeTruthy();
    expect(mockSignOut).not.toHaveBeenCalled();
  });
});
