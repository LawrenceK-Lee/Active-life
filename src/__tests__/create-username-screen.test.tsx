import { fireEvent, render, screen } from '@testing-library/react-native';

import CreateUsernameScreen from '../../app/create-username';
import type { UsernameAvailability } from '@/data';
import { ThemeProvider } from '@/theme';

const mockAvailability = jest.fn<UsernameAvailability, [string]>();
const mockMutate = jest.fn();

jest.mock('@/data', () => ({
  useUsernameAvailable: (name: string) => mockAvailability(name),
  useSetUsername: () => ({ mutate: mockMutate, isPending: false, error: null }),
  signOut: jest.fn(() => Promise.resolve()),
}));

async function renderScreen() {
  await render(
    <ThemeProvider>
      <CreateUsernameScreen />
    </ThemeProvider>,
  );
  return screen.getByRole('button', { name: 'Continue' });
}

describe('CreateUsernameScreen', () => {
  beforeEach(() => {
    mockAvailability.mockReset();
    mockMutate.mockReset();
  });

  it('shows the title, the @ prefix and the helper caption', async () => {
    mockAvailability.mockReturnValue({ status: 'idle' });
    await renderScreen();
    expect(screen.getByText('Pick a username')).toBeTruthy();
    expect(screen.getByLabelText('Username').props.value).toBe('@');
    expect(screen.getByText('3–20 characters · letters, numbers, _ and .')).toBeTruthy();
  });

  it('disables Continue while checking', async () => {
    mockAvailability.mockReturnValue({ status: 'checking', value: 'sage' });
    const button = await renderScreen();
    expect(screen.getByText('Checking…')).toBeTruthy();
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('disables Continue when taken', async () => {
    mockAvailability.mockReturnValue({ status: 'taken', value: 'sage' });
    const button = await renderScreen();
    expect(screen.getByText('Taken')).toBeTruthy();
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('shows the format message when invalid', async () => {
    mockAvailability.mockReturnValue({ status: 'invalid', message: 'At least 3 characters' });
    const button = await renderScreen();
    expect(screen.getByText('At least 3 characters')).toBeTruthy();
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('enables Continue when available and saves the normalised name', async () => {
    mockAvailability.mockReturnValue({ status: 'available', value: 'sage.lifter' });
    const button = await renderScreen();
    expect(screen.getByText('✓ Available')).toBeTruthy();
    expect(button.props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(button);
    expect(mockMutate).toHaveBeenCalledWith('sage.lifter');
  });

  it('strips the @ prefix from what the user types', async () => {
    mockAvailability.mockReturnValue({ status: 'idle' });
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText('Username'), '@Sage');
    expect(mockAvailability).toHaveBeenLastCalledWith('Sage');
  });
});
