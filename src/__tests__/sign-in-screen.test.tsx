import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SignInScreen from '../../app/(auth)/sign-in';
import { ThemeProvider } from '@/theme';

// The first render in a cold, parallel Jest run can be slow.
jest.setTimeout(20000);

const mockSignIn = jest.fn();

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: unknown }) => children,
}));

jest.mock('@/data/supabase', () => ({
  getSupabase: () => ({ auth: { signInWithPassword: mockSignIn } }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderScreen() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <SignInScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('SignInScreen', () => {
  beforeEach(() => {
    mockSignIn.mockReset().mockResolvedValue({ data: {}, error: null });
  });

  it('offers email + password only (no code option, no checklist)', async () => {
    await renderScreen();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.queryByText(/code/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /code/i })).toBeNull();
    expect(screen.queryByText('At least 8 characters')).toBeNull();
  });

  it('signs in with any non-empty password (older passwords still work)', async () => {
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'me@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'old');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(mockSignIn).toHaveBeenCalledWith({ email: 'me@example.com', password: 'old' });
  });

  it('shows a friendly message for invalid credentials', async () => {
    mockSignIn.mockResolvedValue({
      data: {},
      error: { code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' },
    });
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'me@example.com');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'wrong');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Email or password is incorrect.')).toBeTruthy();
  });
});
