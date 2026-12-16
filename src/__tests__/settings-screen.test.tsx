import { fireEvent, render, screen } from '@testing-library/react-native';

import SettingsScreen from '../../app/settings';
import { DEFAULT_THEME, ThemeProvider, useThemeStore } from '@/theme';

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
