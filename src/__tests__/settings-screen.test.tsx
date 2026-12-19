import { fireEvent, render, screen } from '@testing-library/react-native';

import SettingsScreen from '../../app/settings';
import { DEFAULT_THEME, ThemeProvider, useThemeStore } from '@/theme';

const mockUpdate = jest.fn();
const mockPush = jest.fn();
let mockCycleEnabled = true;
let mockPartner: { username: string } | null = null;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/data/entitlements', () => ({
  useProStatus: () => ({
    status: { active: false, source: null, expiresAt: null },
    isPending: false,
  }),
  useRedeemAccessCode: () => ({ mutate: jest.fn(), isPending: false }),
}));

jest.mock('@/data', () => ({
  useSession: () => ({ session: { user: { id: 'u1', email: 'lia@example.com' } }, loading: false }),
  useProfile: () => ({ data: { username: 'sage.lifter', show_partner_cycle: true } }),
  useCycleEnabled: () => mockCycleEnabled,
  usePartner: () => ({ data: mockPartner }),
  useUpdateProfile: () => ({ mutate: mockUpdate, isPending: false, error: null }),
  signOut: jest.fn(() => Promise.resolve()),
}));

describe('SettingsScreen', () => {
  beforeEach(() => {
    useThemeStore.setState(DEFAULT_THEME);
    mockUpdate.mockClear();
    mockCycleEnabled = true;
    mockPartner = null;
    mockPush.mockClear();
  });

  it('shows the cycle & partner toggles and turns tracking off via the profile only', async () => {
    await render(
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>,
    );
    expect(
      screen.getByText('Off hides the Cycle tab and all period info. Your data is kept.'),
    ).toBeTruthy();
    expect(screen.getByText("Your partner's phase card on Today")).toBeTruthy();
    expect(screen.getByText('Not linked ›')).toBeTruthy();
    const cycle = screen.getByTestId('toggle-cycle-tracking');
    expect(cycle.props.value).toBe(true);
    expect(screen.getByTestId('toggle-show-partner-cycle').props.value).toBe(true);

    await fireEvent(cycle, 'valueChange', false);
    expect(mockUpdate).toHaveBeenCalledWith({ cycle_tracking: false });
    await fireEvent(screen.getByTestId('toggle-show-partner-cycle'), 'valueChange', false);
    expect(mockUpdate).toHaveBeenCalledWith({ show_partner_cycle: false });
  });

  it('shows macros off by default for a new profile', async () => {
    await render(
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>,
    );
    const macros = screen.getByTestId('toggle-show-macros');
    expect(macros.props.value).toBe(false);
    await fireEvent(macros, 'valueChange', true);
    expect(mockUpdate).toHaveBeenCalledWith({ show_macros: true });
  });

  it('links the Partner row to the partner screen with the partner username', async () => {
    mockPartner = { username: 'sam.cooks' };
    await render(
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>,
    );
    expect(screen.getByText('@sam.cooks ›')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('settings-partner-row'));
    expect(mockPush).toHaveBeenCalledWith('/partner');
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

  it('links to the privacy policy and the delete-account confirmation', async () => {
    await render(
      <ThemeProvider>
        <SettingsScreen />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByTestId('settings-privacy-row'));
    expect(mockPush).toHaveBeenCalledWith('/privacy');
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(mockPush).toHaveBeenCalledWith('/delete-account');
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
