import { fireEvent, render, screen } from '@testing-library/react-native';

import SettingsScreen from '../../app/settings';
import { DEFAULT_THEME, ThemeProvider, useThemeStore } from '@/theme';

jest.mock('@/data', () => ({
  useSession: () => ({ session: { user: { id: 'u1', email: 'lia@example.com' } }, loading: false }),
  useProfile: () => ({ data: { username: 'sage.lifter' } }),
  signOut: jest.fn(() => Promise.resolve()),
}));

describe('SettingsScreen', () => {
  beforeEach(() => {
    useThemeStore.setState(DEFAULT_THEME);
  });

  it('renders the three theme tiles and the mode chips', async () => {
    await render(
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText('Sage theme')).toBeTruthy();
    expect(screen.getByLabelText('Clay theme')).toBeTruthy();
    expect(screen.getByLabelText('Moss theme')).toBeTruthy();
    expect(screen.getByText('Light')).toBeTruthy();
    expect(screen.getByText('Dark')).toBeTruthy();
    expect(screen.getByText('System')).toBeTruthy();
  });

  it('shows the account card with username, email and Sign out', async () => {
    await render(
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>,
    );
    expect(screen.getByText('Account')).toBeTruthy();
    expect(screen.getByText('@sage.lifter')).toBeTruthy();
    expect(screen.getByText('lia@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    expect(screen.getByText('Cycle & partner')).toBeTruthy();
  });

  it('selects Clay in the store when its tile is pressed', async () => {
    await render(
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByLabelText('Clay theme'));
    expect(useThemeStore.getState().themeId).toBe('clay');
    expect(screen.getByLabelText('Clay theme').props.accessibilityState).toMatchObject({
      checked: true,
    });
  });
});
