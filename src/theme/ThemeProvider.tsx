import { vars } from 'nativewind';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';

import { hexToRgbChannels } from './contrast';
import {
  PALETTES,
  TOKENS,
  tokenVar,
  type ColorScheme,
  type Palette,
  type ThemeId,
  type ThemeMode,
} from './palettes';
import { useThemeStore } from './themeStore';

export interface ThemeValue {
  themeId: ThemeId;
  mode: ThemeMode;
  scheme: ColorScheme;
  /** Raw hex values, only for places that can't take className (tab bar, headers, StatusBar, SVG, Switch). */
  colors: Palette;
}

const ThemeContext = createContext<ThemeValue | null>(null);

/** CSS variables (`--bg: "246 243 238"` …) consumed by the tailwind colour tokens. */
export function paletteVars(palette: Palette): Record<`--${string}`, string> {
  const out: Record<`--${string}`, string> = {};
  for (const token of TOKENS) out[tokenVar(token)] = hexToRgbChannels(palette[token]);
  return out;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const themeId = useThemeStore((s) => s.themeId);
  const mode = useThemeStore((s) => s.mode);
  const system = useColorScheme();
  // The signed-in profile's theme_id/theme_mode is synced into the store by useThemeProfileSync (src/data).

  const scheme: ColorScheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  const colors = PALETTES[themeId][scheme];

  const value = useMemo<ThemeValue>(
    () => ({ themeId, mode, scheme, colors }),
    [themeId, mode, scheme, colors],
  );
  const style = useMemo(() => vars(paletteVars(colors)), [colors]);

  return (
    <ThemeContext.Provider value={value}>
      <View style={[{ flex: 1 }, style]}>{children}</View>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
