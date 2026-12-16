// Earthy palettes (docs/SPEC.md §8). Hex values live only here; components use theme classes.
// Every palette × scheme is checked by src/theme/__tests__/palettes.test.ts for WCAG AA contrast.

export type ThemeId = 'sage' | 'clay' | 'moss';
export type ThemeMode = 'light' | 'dark' | 'system';
export type ColorScheme = 'light' | 'dark';

export const TOKENS = [
  'bg',
  'surface',
  'surface2',
  'border',
  'text',
  'textMuted',
  'primary',
  'primaryContrast',
  'accent',
  'accentContrast',
  'success',
  'warning',
  'danger',
  'period',
  'periodContrast',
  'fertile',
] as const;

export type Token = (typeof TOKENS)[number];
export type Palette = Record<Token, string>;

export const PALETTES: Record<ThemeId, Record<ColorScheme, Palette>> = {
  sage: {
    light: {
      bg: '#F6F3EE',
      surface: '#FFFFFF',
      surface2: '#EFEAE2',
      border: '#E3DCD1',
      text: '#2F2A25',
      textMuted: '#746D63',
      primary: '#7C9A7E',
      primaryContrast: '#1C1F1B',
      accent: '#D08C60',
      accentContrast: '#2F2A25',
      success: '#4E6E51',
      warning: '#916321',
      danger: '#AC4439',
      period: '#BB5548',
      periodContrast: '#FFFFFF',
      fertile: '#C9A24B',
    },
    dark: {
      bg: '#1C1F1B',
      surface: '#262A25',
      surface2: '#30352F',
      border: '#3A4038',
      text: '#EDE8E0',
      textMuted: '#A39B90',
      primary: '#9DB89F',
      primaryContrast: '#1C1F1B',
      accent: '#E0A27A',
      accentContrast: '#1C1F1B',
      success: '#8DBA90',
      warning: '#E0B45E',
      danger: '#E07A6E',
      period: '#D9837A',
      periodContrast: '#1C1F1B',
      fertile: '#DDBA6A',
    },
  },
  clay: {
    light: {
      bg: '#F7F1EA',
      surface: '#FFFFFF',
      surface2: '#F0E6DB',
      border: '#E6D8CA',
      text: '#33261F',
      textMuted: '#76655A',
      primary: '#A6644A',
      primaryContrast: '#FFFFFF',
      accent: '#8A8F5C',
      accentContrast: '#211A16',
      success: '#4E6E51',
      warning: '#916321',
      danger: '#AC4439',
      period: '#BB5548',
      periodContrast: '#FFFFFF',
      fertile: '#C9A24B',
    },
    dark: {
      bg: '#211A16',
      surface: '#2C231E',
      surface2: '#372C26',
      border: '#43362E',
      text: '#F0E6DC',
      textMuted: '#AE9D90',
      primary: '#D08F75',
      primaryContrast: '#211A16',
      accent: '#ABB07A',
      accentContrast: '#211A16',
      success: '#8DBA90',
      warning: '#E0B45E',
      danger: '#E57F6F',
      period: '#D9837A',
      periodContrast: '#211A16',
      fertile: '#DDBA6A',
    },
  },
  moss: {
    light: {
      bg: '#F2F1EC',
      surface: '#FFFFFF',
      surface2: '#E8E7DF',
      border: '#DAD9CE',
      text: '#262922',
      textMuted: '#686B5F',
      primary: '#5E7153',
      primaryContrast: '#FFFFFF',
      accent: '#C9A24B',
      accentContrast: '#262922',
      success: '#496E4B',
      warning: '#8A6420',
      danger: '#AC4439',
      period: '#BB5548',
      periodContrast: '#FFFFFF',
      fertile: '#C9A24B',
    },
    dark: {
      bg: '#181B16',
      surface: '#22261F',
      surface2: '#2C3128',
      border: '#363C31',
      text: '#E8E9E0',
      textMuted: '#9EA393',
      primary: '#85997A',
      primaryContrast: '#181B16',
      accent: '#DDBA6A',
      accentContrast: '#181B16',
      success: '#8DBA90',
      warning: '#E0B45E',
      danger: '#E07A6E',
      period: '#D9837A',
      periodContrast: '#181B16',
      fertile: '#DDBA6A',
    },
  },
};

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  /** Picker tile colours: the light palette's primary and accent. */
  swatch: { primary: string; accent: string };
}

export const THEME_IDS: readonly ThemeId[] = ['sage', 'clay', 'moss'];

const LABELS: Record<ThemeId, string> = { sage: 'Sage', clay: 'Clay', moss: 'Moss' };

export const THEMES: readonly ThemeMeta[] = THEME_IDS.map((id) => ({
  id,
  label: LABELS[id],
  swatch: { primary: PALETTES[id].light.primary, accent: PALETTES[id].light.accent },
}));

export const THEME_MODES: readonly { id: ThemeMode; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'system', label: 'System' },
];

/** CSS variable name for a token, matching tailwind.config.js (`surface2` → `--surface-2`). */
export function tokenVar(token: Token): `--${string}` {
  const kebab = token.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase();
  return `--${kebab}`;
}
