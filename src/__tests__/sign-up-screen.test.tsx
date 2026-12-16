import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SignUpScreen from '../../app/(auth)/sign-up';
import { ThemeProvider } from '@/theme';

// The first render in a cold, parallel Jest run can be slow.
jest.setTimeout(20000);

const mockSignUp = jest.fn();
const mockVerifyOtp = jest.fn();
const mockResend = jest.fn();

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: unknown }) => children,
}));

jest.mock('@/data/supabase', () => ({
  getSupabase: () => ({
    auth: { signUp: mockSignUp, verifyOtp: mockVerifyOtp, resend: mockResend },
  }),
}));

const EMAIL = 'new@example.com';
const PASSWORD = 'Secret123';
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderScreen() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <SignUpScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

async function renderAndSignUp() {
  await renderScreen();
  await fireEvent.changeText(screen.getByLabelText('Email'), EMAIL);
  await fireEvent.changeText(screen.getByLabelText('Password'), PASSWORD);
  await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));
}

describe('SignUpScreen without a session (email confirmation on)', () => {
  beforeEach(() => {
    mockSignUp.mockReset().mockResolvedValue({ data: { session: null, user: {} }, error: null });
    mockVerifyOtp.mockReset().mockResolvedValue({ data: {}, error: null });
    mockResend.mockReset().mockResolvedValue({ data: {}, error: null });
  });

  it('shows the code entry for the email it was sent to', async () => {
    await renderAndSignUp();
    expect(mockSignUp).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
    expect(screen.getByText('Check your email')).toBeTruthy();
    expect(screen.getByText(`We sent a 6-digit code to ${EMAIL}.`)).toBeTruthy();
    expect(screen.getByLabelText('6-digit code')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign up' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirm' }).props.accessibilityState).toMatchObject({
      disabled: true,
    });
  });

  it('confirms with verifyOtp type signup', async () => {
    await renderAndSignUp();
    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '12 34-56');
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
    expect(mockVerifyOtp).toHaveBeenCalledWith({ email: EMAIL, token: '123456', type: 'signup' });
  });

  it('shows a verify error inline', async () => {
    mockVerifyOtp.mockResolvedValue({
      data: {},
      error: { message: 'Token has expired or is invalid' },
    });
    await renderAndSignUp();
    await fireEvent.changeText(screen.getByLabelText('6-digit code'), '000000');
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByText('That code is wrong or has expired.')).toBeTruthy();
    expect(screen.getByText('Check your email')).toBeTruthy();
  });

  it('resends the sign-up code', async () => {
    await renderAndSignUp();
    await fireEvent.press(screen.getByRole('button', { name: 'Resend code' }));
    expect(mockResend).toHaveBeenCalledWith({ type: 'signup', email: EMAIL });
  });
});

const signUpDisabled = () =>
  screen.getByRole('button', { name: 'Sign up' }).props.accessibilityState?.disabled;

describe('SignUpScreen password checklist', () => {
  beforeEach(() => {
    mockSignUp.mockReset().mockResolvedValue({ data: { session: {}, user: {} }, error: null });
  });

  it('shows every rule as not met before typing', async () => {
    await renderScreen();
    for (const label of [
      'At least 8 characters',
      'A lowercase letter',
      'An uppercase letter',
      'A number',
    ]) {
      expect(screen.getByLabelText(`${label}, not met`)).toBeTruthy();
    }
  });

  it('flips rows live as the password changes', async () => {
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText('Password'), 'abc');
    expect(screen.getByLabelText('A lowercase letter, met')).toBeTruthy();
    expect(screen.getByLabelText('An uppercase letter, not met')).toBeTruthy();
    expect(screen.getByLabelText('At least 8 characters, not met')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Password'), 'Abcdefg1');
    expect(screen.getByLabelText('At least 8 characters, met')).toBeTruthy();
    expect(screen.getByLabelText('An uppercase letter, met')).toBeTruthy();
    expect(screen.getByLabelText('A number, met')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Password'), 'Abcdefgh');
    expect(screen.getByLabelText('A number, not met')).toBeTruthy();
  });

  it('keeps Sign up disabled until the email is valid and every rule is met', async () => {
    await renderScreen();
    expect(signUpDisabled()).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Email'), EMAIL);
    expect(signUpDisabled()).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Password'), 'abcdefg1');
    expect(signUpDisabled()).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Password'), PASSWORD);
    expect(signUpDisabled()).toBe(false);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'not-an-email');
    expect(signUpDisabled()).toBe(true);
  });

  it('shows a friendly message for a server weak_password error', async () => {
    mockSignUp.mockResolvedValue({
      data: { session: null, user: null },
      error: {
        name: 'AuthWeakPasswordError',
        code: 'weak_password',
        status: 422,
        reasons: ['characters'],
        message:
          'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789.',
      },
    });
    await renderAndSignUp();
    expect(
      screen.getByText('Password needs a lowercase letter, an uppercase letter and a number.'),
    ).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
  });

  it('shows a friendly message when the account already exists', async () => {
    mockSignUp.mockResolvedValue({
      data: { session: null, user: null },
      error: { code: 'user_already_exists', status: 422, message: 'User already registered' },
    });
    await renderAndSignUp();
    expect(
      screen.getByText('An account with this email already exists. Try signing in.'),
    ).toBeTruthy();
  });
});
