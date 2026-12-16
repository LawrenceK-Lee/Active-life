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
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderAndSignUp() {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <SignUpScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await fireEvent.changeText(screen.getByLabelText('Email'), EMAIL);
  await fireEvent.changeText(screen.getByLabelText('Password'), 'secret123');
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
    expect(mockSignUp).toHaveBeenCalledWith({ email: EMAIL, password: 'secret123' });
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
