import { DEFAULT_THEME, useThemeStore } from '../themeStore';

describe('themeStore', () => {
  it('defaults to sage + system', () => {
    expect(DEFAULT_THEME).toEqual({ themeId: 'sage', mode: 'system' });
    const { themeId, mode } = useThemeStore.getState();
    expect(themeId).toBe('sage');
    expect(mode).toBe('system');
  });

  it('updates themeId and mode through its setters', () => {
    useThemeStore.getState().setThemeId('moss');
    useThemeStore.getState().setMode('dark');
    expect(useThemeStore.getState()).toMatchObject({ themeId: 'moss', mode: 'dark' });
  });
});
